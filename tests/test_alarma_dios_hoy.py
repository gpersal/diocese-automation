from datetime import date, timedelta
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from alarma_dios_hoy import build_report, email_pending, email_test, reference_key
from gmail_alarma import GmailError, SCOPE


AS_OF = "2026-12-09"
TARGETS = [(date.fromisoformat(AS_OF) + timedelta(days=n)).isoformat() for n in (1, 2, 3)]
ORDO = {"items": [{"date": day, "sections": {"Evangelio": "Mt 21, 23-27\nTexto"}} for day in TARGETS]}
ACI = {"items": [{"date": day, "candidates": [{"name": "San Juan de la Cruz"}, {"name": "Santa Ejemplo"}]}
                 for day in TARGETS]}


def panel(evangelios=None, santos=None, complete=True):
    result = {"evangelios": evangelios or [], "santos": santos or []}
    result["coverage"] = {kind: {"complete": complete, "expected_total": len(items)}
                          for kind, items in result.items()}
    return result


class EditorialAlarmTest(unittest.TestCase):
    def test_exact_citation_and_every_saint(self):
        report = build_report(AS_OF, ORDO, ACI, panel(
            [{"reference": "Mateo 21,23–27", "admin_id": 1}],
            [{"name": "San Juan de la Crúz, presbítero", "admin_id": 2}],
        ))
        self.assertEqual([(r["date"], r["status"]) for r in report["items"]],
                         [(day, status) for day in TARGETS for status in ("encontrado", "encontrado", "faltante")])
        self.assertEqual(report["items"][0]["deadline"], "2026-12-08")

    def test_incomplete_inventory_never_claims_absence(self):
        report = build_report(AS_OF, ORDO, ACI, panel([], [{"name": "San Juan de la Cruz", "admin_id": 2}], False))
        self.assertEqual([r["status"] for r in report["items"][:3]],
                         ["sin_verificar", "encontrado", "sin_verificar"])

    def test_duplicates_and_nonmatching_titles(self):
        report = build_report(AS_OF, ORDO, ACI, panel(
            [{"reference": "Mt 21, 23-27.29", "admin_id": 1}, {"reference": "Mt 21, 23-28", "admin_id": 2}],
            [{"name": "San Juan de la Cruz", "admin_id": 3}, {"name": "San Juan de la Cruz", "admin_id": 4}],
        ))
        self.assertEqual([r["status"] for r in report["items"][:3]], ["faltante", "ambiguo", "faltante"])
        self.assertEqual(report["inventory"]["santos"]["possible_duplicates"][0]["admin_ids"], ["3", "4"])

    def test_optional_saint_and_source_failure(self):
        aci = {"items": [{"date": TARGETS[0], "status": "optional_missing", "candidates": []}]}
        report = build_report(AS_OF, {}, aci, panel())
        self.assertEqual([r["status"] for r in report["items"]],
                         ["sin_verificar", "sin_santo_en_aci"] + ["sin_verificar"] * 4)

    def test_snapshot_only_fills_dates_missing_from_live_ordo(self):
        snapshot = {"items": [*ORDO["items"], {"date": "2026-12-13", "sections": {"Evangelio": "Jn 1, 6-8"}}]}
        live = {"items": [{"date": TARGETS[0], "sections": {"Evangelio": "Mt 11, 11-15"}}]}
        report = build_report(AS_OF, live, ACI, panel(), ordo_snapshot=snapshot)
        gospels = [(row["date"], row["identity"]) for row in report["items"] if row["kind"] == "evangelios"]
        self.assertEqual(gospels, list(zip(TARGETS, ["Mt 11, 11-15", "Mt 21, 23-27", "Mt 21, 23-27"])))

    def test_reference_cannot_match_truncated_prefix(self):
        self.assertEqual(reference_key("Jn 1, 1-5.9-14"), "jn1,1-5.9-14")
        self.assertEqual(reference_key("Jn 1, 1-5a"), "jn1,1-5a")
        self.assertEqual(reference_key("Jn 1, 1-5 o 1-9"), "")

    @patch.dict("os.environ", {"ALARMA_GMAIL_CLIENT_ID": "client", "ALARMA_GMAIL_CLIENT_SECRET": "test",
                              "ALARMA_GMAIL_REFRESH_TOKEN": "refresh", "ALARMA_EMAIL_FROM": "from@example.org",
                              "ALARMA_EMAIL_TO": "to@example.org"})
    @patch("alarma_dios_hoy.send_email")
    def test_successful_delivery_is_recorded_for_rerun(self, send):
        report = build_report(AS_OF, ORDO, ACI, panel())
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp) / "sent.json"
            self.assertEqual(email_pending(report, state), "enviado")
            self.assertEqual(email_pending(report, state), "sin_avisos_nuevos")
            send.assert_called_once()

    @patch("alarma_dios_hoy.gmail_settings", return_value=("client", "secret", "refresh", "sender", "recipient"))
    @patch("gmail_alarma.send_email")
    def test_explicit_delivery_test_uses_generic_body(self, send, settings):
        self.assertEqual(email_test(), "prueba_enviada")
        send.assert_called_once()
        self.assertIn("Prueba de correo", send.call_args.args[1])

    @patch("alarma_dios_hoy.gmail_settings", return_value=None)
    def test_explicit_delivery_test_requires_configuration(self, settings):
        with self.assertRaisesRegex(GmailError, "Falta configurar Gmail OAuth"):
            email_test()

    @patch("gmail_alarma.post_json", side_effect=[{"access_token": "short_lived", "scope": SCOPE}, {"id": "message"}])
    def test_gmail_requests_send_only_scope_and_only_calls_send(self, post):
        from gmail_alarma import send_email, SEND_URL, TOKEN_URL

        send_email(("id", "secret", "refresh", "from@example.org", "to@example.org"), "Dios Hoy", "Prueba")
        refresh_request, send_request = [call.args[0] for call in post.call_args_list]
        self.assertEqual(refresh_request.full_url, TOKEN_URL)
        self.assertIn(b"gmail.send", refresh_request.data)
        self.assertEqual(send_request.full_url, SEND_URL)
        self.assertEqual(send_request.get_header("Authorization"), "Bearer short_lived")

    @patch("gmail_alarma.post_json", return_value={"access_token": "short_lived", "scope": SCOPE + " https://mail.google.com/"})
    def test_gmail_refuses_an_overly_broad_token(self, post):
        from gmail_alarma import send_email

        with self.assertRaisesRegex(GmailError, "exclusivo"):
            send_email(("id", "secret", "refresh", "from@example.org", "to@example.org"), "Alarma", "Prueba")
        post.assert_called_once()


if __name__ == "__main__":
    unittest.main()
