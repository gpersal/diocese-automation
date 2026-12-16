import io
import json
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from alarma_aci import fallback_dates
from alarma_correo_entrega import deliver
from alarma_entrega import check_unique, message, validate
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
