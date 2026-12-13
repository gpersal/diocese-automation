import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from alarma_lanzar import collect, dispatch, receive, prepare
from alarma_operativa import window
from alarma_ordo import ORIGIN


class OnlineProduction(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 14, 1, tzinfo=timezone.utc)
        self.dates = window("2026-12-13")
        self.sha = "1" * 40
        self.rows = [dict(date=day, celebration=f"{n} diciembre, {weekday}. Feria de Adviento",
                          heading=f"{n} diciembre, {weekday}. Feria de Adviento", attempts=1,
                          citation="Mt 5,13-16", source=ORIGIN + "/liturgico",
                          detail=ORIGIN + "/detalle-dia-liturgico", scope="Colombia",
                          edition="Ordo 2027", valid_from="2026-11-29", valid_to="2027-11-27",
                          variant="misa_unica", extracted_at=self.now.isoformat(), text="privado")
                     for n, (day, weekday) in enumerate(zip(
                         self.dates, "lunes martes miercoles jueves viernes sabado domingo".split()), 14)]
        self.rows[2].update(citation="Lc 7,19-23", reading_view=ORIGIN + "/lectura-dia",
                            summary_citation="Lc 7,18b-23")

    def test_no_human_input_and_no_panel_credentials_in_browser(self):
        def reader(command, **kwargs):
            self.assertEqual(command[-7:], self.dates)
            self.assertFalse({"GH_TOKEN", "GITHUB_TOKEN", "DIOCESIS_PASSWORD"} & kwargs["env"].keys())
            Path(command[2]).write_text(json.dumps({"items": self.rows}))
        with patch.dict("os.environ", GH_TOKEN="privado", DIOCESIS_PASSWORD="privado"):
            payload = collect(self.now, self.sha, run=reader)
        send = Mock()
        dispatch(payload, run=send)
        self.assertNotIn("privado", str(send.call_args))
        self.assertNotIn("main", send.call_args.args[0])
        self.assertIn("--json", send.call_args.args[0])
        body = json.loads(send.call_args.kwargs["input"])["ordo_web"]
        rows = receive(body, self.now, self.sha)
        self.assertEqual([r["date"] for r in rows], self.dates)
        self.assertEqual(rows[2]["citation"], "Lc 7,19-23")
        self.assertTrue(all(r["acquisition"] == "lector_web_local" for r in rows))

    def test_stale_duplicate_changed_revision_and_wrong_day_are_not_trusted(self):
        self.rows[0]["heading"] = self.rows[1]["heading"]
        self.rows.append(self.rows[1])
        self.rows[2]["extracted_at"] = (self.now - timedelta(hours=3)).isoformat()
        self.rows[3]["source"] = "https://elsewhere.invalid/"
        raw = json.dumps(prepare(self.rows, self.now, self.sha))
        rows = receive(raw, self.now, self.sha)
        self.assertEqual(sum(bool(r.get("citation")) for r in rows), 3)
        self.assertEqual(rows[1]["reason"], "ordo_fecha_duplicada")
        for now, sha, body in [(self.now, "2" * 40, raw), (self.now + timedelta(hours=2), self.sha, raw),
                               (self.now, self.sha, "{"), (self.now, self.sha, "[]")]:
            invalid = receive(body, now, sha)
            self.assertEqual(len(invalid), 7)
            self.assertTrue(all(row["status"] == "sin_verificar" for row in invalid))

    def test_no_automatic_site_switch_or_partial_loss(self):
        partial = self.rows[:2] + [dict(date=self.dates[2], status="sin_verificar",
                                      attempts=1, reason="cloudflare_desafio")]
        rows = receive(json.dumps(prepare(partial, self.now, self.sha)), self.now, self.sha)
        self.assertEqual(len(rows), 7)
        self.assertTrue(rows[1]["citation"])
        self.assertEqual(rows[2]["reason"], "cloudflare_desafio")
        self.assertFalse(rows[-1].get("citation"))
        failed = collect(self.now, self.sha, run=Mock(side_effect=FileNotFoundError()))
        self.assertEqual(len(failed["items"]), 7)
        self.assertFalse(any(row.get("citation") for row in failed["items"]))
