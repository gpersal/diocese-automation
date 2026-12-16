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
        mail = self.mail | dict(ORDO_REVALIDAR=key, AVISO=json.dumps("Resumen"))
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

    def test_mail_mime_includes_safe_dashboard_and_readable_fallback(self):
        report = build(self.base, self.receive(), {}, {}, {})
        first = report["days"][0]
        first["assignment"]["gospel"] = ["privado"]
        first["proposal"] = {"gospel_id": "ID-privado"}
        first["ordo"]["liturgy"].update(colors=["Morado"], week=3, title="<b>Feria</b>")
        envelope = dict(text=message(report), week=email_week(report))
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

    def test_first_two_turns_defer_technical_failures_but_final_turn_sends_diagnostic(self):
        transport = Mock()
        env = self.mail | dict(ORDO_CORREO="diario", RESULTADO="failure")
        for slot in ("0630", "0730"):
            with self.assertRaises(GmailError):
                deliver(env | dict(ORDO_TURNO=slot), self.now.date(), transport)
        self.assertFalse(deliver(env | dict(ORDO_TURNO="0830"), self.now.date(), transport))
        transport.assert_called_once()
        self.assertIn("no se confirman faltantes", transport.call_args.args[2])

    def test_single_message_with_run_link_and_sanitized_fallback(self):
        for mode, result, body in ((self.base, "success", "Resumen"), ("diario", "failure", "Parcial"),
                                   (self.base, "failure", "")):
            transport = Mock()
            ok = deliver(self.mail | dict(ORDO_CORREO=mode, RESULTADO=result, AVISO=json.dumps(body)),
                         self.now.date(), transport)
            transport.assert_called_once()
            _, subject, content = transport.call_args.args
            self.assertEqual(ok, result == "success")
            self.assertIn("/actions/runs/23", content)
            self.assertIn(body or "no se confirman faltantes", content)
            self.assertIn("semanal" if ok else "incompleta", subject)
