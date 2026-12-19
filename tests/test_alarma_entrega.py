import base64
from email import message_from_bytes, policy
import io
import json
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from alarma_aci import fallback_dates
from alarma_correo_entrega import deliver
from alarma_revision_enlace import bind_recipient, review_url
from alarma_entrega import check_unique, email_week, message, validate
from alarma_operativa import build, window
from alarma_ordo import ORIGIN
from gmail_alarma import GmailError


class Delivery(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 17, 15, tzinfo=timezone.utc)
        self.base = "2026-12-17"
        self.dates = window(self.base)
        self.env = dict(GITHUB_ACTIONS="true", RUNNER_ENVIRONMENT="github-hosted", GITHUB_RUN_ATTEMPT="1",
                        GITHUB_EVENT_NAME="workflow_dispatch", GITHUB_REF="refs/heads/main",
                        GITHUB_REPOSITORY="gpersal/diocese-automation", GITHUB_ACTOR_ID="55",
                        ORDO_ACTOR_ID="55", GITHUB_RUN_ID="23", GH_TOKEN="test")
        self.packet = dict(schema="ordo.entrega.v1", generated_at=self.now.isoformat(), base=self.base,
                           attempts=1, items=[
                               dict(date=day, attempts=1, status="sin_verificar", reason="browser_run_http_403")
                               for day in self.dates])
        self.packet["items"][0] = dict(
            date=self.dates[0], edition="Ordo 2027", valid_from="2026-11-29", valid_to="2027-11-27",
            extracted_at=self.now.isoformat(), scope="Colombia", variant="misa_unica", citation="Mt 1,18-24",
            source=ORIGIN + "/liturgico", detail=ORIGIN + "/detalle-dia-liturgico",
            heading="18 diciembre, viernes. Memoria, Blanco", celebration="San Ejemplo", private="no publicar")
        self.mail = dict(self.env, FECHA_REVISION=self.base, ORDO_CORREO=self.base, RESULTADO="success",
                         ALARMA_GMAIL_CLIENT_ID="test", ALARMA_GMAIL_CLIENT_SECRET="test",
                         ALARMA_GMAIL_REFRESH_TOKEN="test", ALARMA_EMAIL_FROM="from@example.org",
                         ALARMA_EMAIL_TO="to@example.org")

    def receive(self, **overrides):
        inputs = dict(clave="ordo-" + self.base, lote=json.dumps(self.packet))
        return validate(inputs, self.env | overrides, self.now)[1]

    def test_december_24_only_accepts_the_verified_daytime_feria(self):
        heading = "24 de diciembre, jueves. Feria privilegiada, Morado"
        day = dict(self.packet["items"][0], date=self.dates[-1], season="Tiempo de Adviento",
                   citation="Lc 1, 67-79", heading=heading, celebration=heading, season_headings=[
                       "20 diciembre, domingo. 4ª Sem. de Adviento, Morado",
                       "21 de diciembre, lunes. Feria privilegiada, Morado",
                       "22 diciembre, martes. Feria privilegiada, Morado",
                       "23 de diciembre, miércoles. Feria privilegiada, Morado", heading])
        self.packet["items"][-1] = day
        report = build(self.base, self.receive(), {}, {}, {})
        ordo = report["days"][-1]["ordo"]
        self.assertEqual(ordo["citation"], day["citation"])
        self.assertEqual(ordo["liturgy"]["title"], "Jueves de la IV semana de Adviento")
        self.assertEqual(ordo["liturgy"]["color"], "Morado")
        self.assertEqual(ordo["liturgy"]["week_anchor"]["date"], "2026-12-20")
        self.assertEqual(report["days"][-1]["catalogue"][0]["key"], "lc1,67-79")
        for change in (dict(citation="Mt 1,1-25"), dict(citation="Mt 1,18-25"), dict(citation="Lc 2,1-14"),
                       dict(citation="Lc 1,67-78"), dict(season="Tiempo de Navidad"), dict(season=""),
                       dict(heading=heading.replace("Morado", "Blanco")), dict(celebration="Vigilia")):
            with self.subTest(change=change):
                self.packet["items"][-1] = day | change
                result = self.receive()["items"][-1]
                self.assertEqual(result["reason"], "ordo_feria_de_adviento_no_confirmada")
                self.assertNotIn("citation", result)

    def test_must_be_first_attempt_by_authorized_actor_on_main(self):
        for key in ("GITHUB_ACTOR_ID", "GITHUB_RUN_ATTEMPT", "GITHUB_REF", "GITHUB_REPOSITORY",
                    "RUNNER_ENVIRONMENT", "GITHUB_EVENT_NAME", "ORDO_ACTOR_ID"):
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.receive(**{key: ""})

    def test_rejects_old_oversize_duplicate_wrong_date(self):
        original = self.packet
        for changes in (dict(generated_at=(self.now - timedelta(minutes=61)).isoformat()),
                        dict(generated_at=(self.now + timedelta(minutes=6)).isoformat()),
                        dict(base="2026-12-18"), dict(extra="x" * 60000), dict(attempts=0),
                        dict(items=original["items"][:-1]), dict(items=original["items"][:1] * 7)):
            self.packet = original | changes
            with self.assertRaises(ValueError):
                self.receive()

    def test_unknown_or_duplicate_history_stops_before_credentials(self):
        run = dict(id=23, display_title="ordo-" + self.base)
        opener = Mock()
        for count, runs in ((1, [run]), (0, []), (2, [run]), (2, [run, run | {"id": 12}])):
            opener.open.return_value = io.BytesIO(json.dumps(dict(total_count=count, workflow_runs=runs)).encode())
            if len(runs) == count == 1:
                check_unique(self.base, self.env, opener)
            else:
                with self.assertRaises(ValueError):
                    check_unique(self.base, self.env, opener)

    def test_only_one_separately_authorized_recheck_of_a_failed_run(self):
        original = "ordo-" + self.base
        key = original + "-verificar-12"
        inputs = dict(clave=key, lote=json.dumps(self.packet))
        for permit in ("", "diario", self.base, key + "3", "ordo-2026-12-16-verificar-12"):
            with self.assertRaises(ValueError):
                validate(inputs, self.env | dict(ORDO_REVALIDAR=permit), self.now)
        env = self.env | dict(ORDO_REVALIDAR=key)
        self.assertEqual(validate(inputs, env, self.now)[0], self.base)
        previous = dict(id=12, display_title=original, status="completed", conclusion="failure")
        current = dict(id=23, display_title=key)
        opener = Mock()
        for runs in ([current], [previous, current, current], [previous | {"id": 11}, current],
                     [previous | {"conclusion": "success"}, current],
                     [previous | {"status": "in_progress"}, current], [previous, current]):
            opener.open.return_value = io.BytesIO(json.dumps(
                dict(total_count=len(runs), workflow_runs=runs)).encode())
            if runs == [previous, current]:
                check_unique(self.base, env, opener)
            else:
                with self.assertRaises(ValueError):
                    check_unique(self.base, env, opener)
        transport = Mock()
        mail = self.mail | dict(ORDO_REVALIDAR=key, AVISO=json.dumps(dict(text="Resumen", verified=self.dates)))
        for permit in ("", self.base, "diario", key + "3"):
            with self.assertRaises(GmailError):
                deliver(mail | dict(ORDO_CORREO=permit), self.now.date(), transport)
        deliver(mail | dict(ORDO_CORREO=key), self.now.date(), transport)
        transport.assert_called_once()
        self.assertIn("segunda prueba", transport.call_args.args[1])

    def test_citation_and_saint_survive_partial_failure_without_private_values(self):
        data = self.receive()
        self.assertNotIn("no publicar", json.dumps(data))
        self.assertEqual(fallback_dates(self.dates, data), self.dates[1:])
        report = build(self.base, data, {}, {}, {})
        report["days"][0]["assignment"]["gospel"] = ["admin-only"]
        report["days"][0]["proposal"] = {"gospel_id": "private-id"}
        body = message(report)
        for value in ("Mt 1,18-24", "San Ejemplo", "browser_run_http_403", *self.dates):
            self.assertIn(value, body)
        for value in ("admin-only", "private-id", "no publicar", " | faltante"):
            self.assertNotIn(value, body)

    def test_aci_names_survive_missing_ordo_and_unreachable_panel(self):
        candidates = [{"name": "Santa Adelaida"}, {"name": "San Josep Manyanet y Vives"}]
        aci = {"items": [dict(date=self.dates[1], status="verificado", candidates=candidates)]}
        failed = dict(reason="login_abrir_formulario_tiempo_agotado", attempts=3)
        report = build(self.base, self.receive(), aci, {}, {},
                       diagnostics={"asignaciones": failed, "catalogo": failed})
        body = message(report)
        self.assertIn("No se pudo acceder al panel", body)
        self.assertNotIn("provisional", body)
        self.assertIn("Santo: Santa Adelaida", body)
        self.assertIn("Santo: San Josep Manyanet y Vives", body)
        self.assertNotIn("sin_verificar | sin_verificar", body)
        self.assertFalse(report["days"][1]["catalogue"])
        self.assertNotIn("proposal", report["days"][1])

    def test_mail_prioritizes_ordo_and_keeps_distinct_aci_names_without_panel_claims(self):
        aci = {"items": [dict(date=self.dates[0], status="verificado", candidates=[
            {"name": "SAN EJEMPLO, Obispo"}, {"name": "Santa Clara"}, {"name": "Santa Clara, Virgen"}])]}
        report = build(self.base, self.receive(), aci, {}, {})
        body = message(report)
        self.assertIn("Santo (Ordo): San Ejemplo", body)
        self.assertLess(body.index("Santo (Ordo)"), body.index("Santo: Santa Clara"))
        self.assertNotIn("SAN EJEMPLO", body)
        self.assertEqual(body.count("Santa Clara"), 1)
        self.assertIn("  Santo: Santa Clara\n", body)
        self.assertEqual([item["identity"] for item in report["days"][0]["catalogue"]
                          if item["kind"] == "santos"], ["San Ejemplo"])

    def test_no_email_without_date_specific_or_daily_permission(self):
        transport = Mock()
        for changes in (dict(ORDO_CORREO=""), dict(ORDO_CORREO="2026-12-18"),
                        dict(GITHUB_RUN_ATTEMPT="2"), dict(FECHA_REVISION="2026-12-16"),
                        dict(GITHUB_REF="refs/heads/pilot")):
            with self.assertRaises(GmailError):
                deliver(self.mail | changes, self.now.date(), transport)
        transport.assert_not_called()

    def test_private_review_tied_to_recipient_and_run_without_credentials_in_url(self):
        env = self.mail | dict(REVISION_ORIGIN="https://revision.example.org",
                               REVISION_DELIVERY_KEY="a" * 64)
        client = Mock()
        response = io.BytesIO(b"vinculado")
        response.status = 201
        client.open.return_value = response
        bind_recipient(env, client)
        request = client.open.call_args.args[0]
        self.assertEqual(request.full_url, env["REVISION_ORIGIN"] + "/api/destinatario")
        self.assertIn("DiosHoy-Revision/", request.get_header("User-agent"))
        self.assertRegex(request.get_header("X-revision-signature"), r"^[0-9a-f]{64}$")
        self.assertNotIn(env["REVISION_DELIVERY_KEY"], str(request.header_items()))
        receipt = json.loads(request.data)
        self.assertEqual(receipt["run"], "23")
        self.assertRegex(receipt["recipient"], r"^[0-9a-f]{64}$")
        self.assertNotIn(env["ALARMA_EMAIL_TO"].encode(), request.data)
        self.assertEqual(review_url(env), "https://revision.example.org/?revision=23")
        for address in ("", "two@example.org,three@example.org", "a@example.org\nBcc:b@example.org"):
            with self.assertRaises(ValueError):
                bind_recipient(env | dict(ALARMA_EMAIL_TO=address), client)
        client.open.assert_called_once()
        for code, body in ((200, b"vinculado"), (201, b"recibida"), (403, b"")):
            client.open.return_value = io.BytesIO(body)
            client.open.return_value.status = code
            with self.assertRaises(ValueError):
                bind_recipient(env, client)

    def test_link_only_with_valid_review_origin_even_for_plain_fallback(self):
        report = build(self.base, self.receive(), {}, {}, {})
        envelope = dict(text="Resumen", week=email_week(report), verified=self.dates[:3])
        for origin in ("", "http://review.test", "https://user@review.test", "https://review.test/stale",
                       "https://review.test?url=bad", "https://review.test#frag", "https://review..test",
                       "https://review.test"):
            with self.subTest(origin=origin):
                transport = Mock()
                env = self.mail | dict(AVISO=json.dumps(envelope), REVISION_ORIGIN=origin)
                deliver(env, self.now.date(), transport)
                transport.assert_called_once()
                for part in (transport.call_args.args[2], transport.call_args.kwargs["html"]):
                    self.assertEqual(part.count("Revisar y seleccionar días"), int(origin == "https://review.test"))
                    self.assertEqual(part.count("https://review.test/?revision=23"), int(origin == "https://review.test"))
                    self.assertNotIn(self.mail["ALARMA_EMAIL_TO"], part)
        transport = Mock()
        env["AVISO"] = json.dumps(envelope | dict(week={"days": []}))
        deliver(env, self.now.date(), transport)
        self.assertNotIn("html", transport.call_args.kwargs)
        self.assertIn("https://review.test/?revision=23", transport.call_args.args[2])

    def test_mail_mime_includes_safe_dashboard_and_readable_fallback(self):
        report = build(self.base, self.receive(), {}, {}, {})
        first = report["days"][0]
        first["assignment"]["gospel"] = ["privado"]
        first["proposal"] = {"gospel_id": "ID-privado"}
        first["ordo"]["liturgy"].update(colors=["Morado"], week=3, title="<b>Feria</b>")
        envelope = dict(text=message(report), week=email_week(report), verified=self.dates)
        with patch("gmail_alarma.post_with_retries", side_effect=[{"access_token": "test"}, {"id": "test"}]) as post:
            deliver(self.mail | dict(AVISO=json.dumps(envelope)), self.now.date())
        data = json.loads(post.call_args.args[0].data)
        mail = message_from_bytes(base64.urlsafe_b64decode(data["raw"]), policy=policy.default)
        self.assertEqual(mail.get_content_type(), "multipart/alternative")
        plain, visual = (part.get_content() for part in mail.iter_parts())
        for text in (plain, visual):
            for expected in ("San Ejemplo", "Mt 1,18-24", "Morado", "actions/runs/23"):
                self.assertIn(expected, text)
            self.assertNotIn("privado", text)
        self.assertIn("Semana III", visual)
        self.assertIn("&lt;b&gt;Feria&lt;/b&gt;", visual)
        self.assertNotIn("<script", visual)
        self.assertNotIn("<form", visual)
        self.assertEqual(visual.count("Calendario sin verificar"), 7)

    def test_daily_reuse_does_not_extend_manual_expiry(self):
        env = self.env | dict(ORDO_TURNO="0830", ORDO_CORREO="diario")
        row = self.packet["items"][0]
        row["extracted_at"] = (self.now - timedelta(hours=2)).isoformat()
        self.packet.update(reused=[self.dates[0]], attempts=0)
        data = dict(clave="ordo-" + self.base + "-0830", lote=json.dumps(self.packet))
        self.assertEqual(validate(data, env, self.now)[1]["items"][0]["citation"], "Mt 1,18-24")
        with self.assertRaises(ValueError):
            self.receive()
        for changes in (dict(ORDO_TURNO="0630"), dict(ORDO_CORREO=""), dict(ORDO_TURNO="0930")):
            with self.assertRaises(ValueError):
                validate(data, env | changes, self.now)
        row["extracted_at"] = (self.now - timedelta(hours=4)).isoformat()
        data["lote"] = json.dumps(self.packet)
        self.assertEqual(validate(data, env, self.now)[1]["items"][0]["status"], "sin_verificar")

    def test_daily_jobs_require_an_unambiguous_history(self):
        key = "ordo-" + self.base
        env = self.env | dict(ORDO_TURNO="0730")
        previous = dict(display_title=key+"-0630", id=18, status="completed", run_attempt=1)
        current = dict(display_title=key+"-0730", id=23)
        def check(job):
            opener = Mock()
            opener.open.side_effect = [io.BytesIO(json.dumps(data).encode()) for data in [
                dict(total_count=2, workflow_runs=[previous, current]),
                dict(total_count=1, jobs=[dict(name="correo", **job)])]]
            check_unique(self.base, env, opener)
        check(dict(conclusion="skipped"))
        check(dict(conclusion="failure", steps=[dict(name="Gmail no aceptó el envío", conclusion="success")]))
        for outcome in ("success", "failure", "cancelled"):
            with self.assertRaises(ValueError):
                check(dict(conclusion=outcome, steps=[dict(name="Enviar un único resumen o diagnóstico con Gmail",
                                                          conclusion=outcome)]))

    def test_nearest_three_required_even_in_last_turn_and_manual_pilot(self):
        for slot in ("0630", "0730", "0830", ""):
            env = self.mail | dict(ORDO_TURNO=slot, ORDO_CORREO="diario" if slot else self.base)
            for i in range(3):
                transport = Mock()
                without = self.dates[:i] + self.dates[i+1:]
                with self.assertRaises(GmailError):
                    deliver(env | dict(AVISO=json.dumps(dict(text="Parcial", verified=without))),
                            self.now.date(), transport)
                transport.assert_not_called()
            for count in (3, 5, 6, 7):
                transport = Mock()
                notice = json.dumps(dict(text="Resumen", verified=self.dates[:count]))
                complete = deliver(env | dict(AVISO=notice), self.now.date(), transport)
                transport.assert_called_once()
                self.assertEqual(complete, count == 7)
                _, subject, content = transport.call_args.args
                self.assertIn("/actions/runs/23", content)
                self.assertIn(f"{count}/7", content)
                self.assertIn("semanal" if complete else "incompleta", subject)

    def test_no_generic_notice_without_evidence(self):
        for body in ("", "Resumen", {}, dict(text="", verified=self.dates), dict(text="Resumen", verified=[])):
            transport = Mock()
            with self.assertRaises(GmailError):
                deliver(self.mail | dict(AVISO=json.dumps(body)), self.now.date(), transport)
            transport.assert_not_called()

    def test_replace_only_one_failed_pilot_with_skipped_mail(self):
        original = "ordo-" + self.base
        key = original + "-ensayo-15"
        env = self.mail | dict(ORDO_CORREO=key, ORDO_REVALIDAR=key)
        first = dict(id=12, display_title=original, status="completed", conclusion="success", run_attempt=1)
        failed = first | dict(id=15, display_title=original+"-ensayo-12", conclusion="failure")
        current = dict(id=23, display_title=key, run_attempt=1)
        for prior, receipt in ((failed, "success"), (failed, "failure"), (failed, "skipped"),
                               (failed | dict(run_attempt=2), "skipped"), (failed | dict(id=14), "skipped")):
            client = Mock()
            client.open.side_effect = [
                io.BytesIO(json.dumps(dict(total_count=3,workflow_runs=[current,first,prior])).encode()),
                io.BytesIO(json.dumps(dict(total_count=1,jobs=[dict(name="correo",conclusion=receipt)])).encode())]
            if prior == failed and receipt == "skipped":
                check_unique(self.base,env,client)
            else:
                with self.assertRaises(ValueError):
                    check_unique(self.base,env,client)

    def test_new_format_pilot_requires_explicit_key_matching_prior_success(self):
        original = "ordo-" + self.base
        key = original + "-ensayo-12"
        env = self.mail | dict(ORDO_CORREO=key, ORDO_REVALIDAR=key)
        inputs = dict(clave=key, lote=json.dumps(self.packet))
        self.assertEqual(validate(inputs, env, self.now)[0], self.base)
        previous = dict(display_title=original, status="completed", id=12, conclusion="success")
        current = dict(id=23, display_title=key)
        for prior in (previous, previous | dict(id=14), previous | dict(conclusion="failure")):
            client = Mock()
            client.open.return_value = io.BytesIO(json.dumps(dict(
                total_count=2, workflow_runs=[prior, current])).encode())
            if prior == previous:
                check_unique(self.base, env, client)
            else:
                with self.assertRaises(ValueError):
                    check_unique(self.base, env, client)
        transport = Mock()
        deliver(env | dict(AVISO=json.dumps(dict(text="Ensayo", verified=self.dates))), self.now.date(), transport)
        self.assertTrue(transport.call_args.args[1].startswith("[PRUEBA]"))
