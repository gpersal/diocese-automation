import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from alarma_lanzar import clean, collect, main, prepare
from alarma_liturgia import liturgy
from alarma_ordo import saint_observance
from alarma_operativa import window
from alarma_ordo import ORIGIN


class OnlineProduction(unittest.TestCase):
    def test_octava_ordinales_y_feria_sin_titulo_auxiliar(self):
        for number, weekday, detail, citation in (
                (29, "martes", "Día 5° Octava", "Lc 2,22-35"),
                (30, "miércoles", "día 6° Octava", "Lc 2,36-40"),
                (31, "jueves", "Día 7º de la Octava", "Jn 1,1-18")):
            target = f"2026-12-{number}"
            heading = f"{number} de diciembre, {weekday}. {detail} de Navidad, Feria, Blanco"
            row = dict(self.rows[0], date=target, heading=heading, citation=citation,
                       celebration="null" if number == 29 else heading, season="Tiempo de Navidad")
            parsed = clean([row], target, self.now)
            self.assertEqual(parsed["citation"], citation)
            self.assertEqual(saint_observance(parsed), "sin_santo_aplicable")
            fields = liturgy(target, parsed)
            self.assertEqual(fields["reason"], "")
            self.assertEqual(fields["title"], ("V", "VI", "VII")[number - 29] + " día de la Octava de Navidad")
            self.assertEqual(fields["color"], "Blanco")
        wrong = heading.replace("7º", "5°")
        self.assertEqual(liturgy(target, dict(parsed, heading=wrong, celebration=wrong))["reason"],
                         "liturgia_octava_en_conflicto")

    def test_runner_freezes_bogota_date_before_midnight_during_collection(self):
        with TemporaryDirectory() as folder:
            env_file = Path(folder) / "env"
            start = datetime(2026, 12, 1, 4, 59, 59, tzinfo=timezone.utc)
            summary_file = Path(folder) / "summary"
            with patch.dict("os.environ", GITHUB_ACTIONS="true", RUNNER_ENVIRONMENT="github-hosted",
                            GITHUB_STEP_SUMMARY=str(summary_file),
                            GITHUB_ENV=str(env_file)), patch.object(sys, "argv", [
                    "alarma_lanzar.py", "--output", str(Path(folder) / "data.json")]), \
                    patch("alarma_lanzar.datetime") as clock, patch("alarma_lanzar.collect") as reader, \
                    patch("builtins.print"):
                clock.now.return_value = start
                reader.return_value = prepare({"attempts": 2, "usage": [
                    {"ms": 31082, "close": "closing", "id": "privado"},
                    {"ms": "privado", "close": "privado"}]}, start)
                main()
                reader.assert_called_once_with(start)
                self.assertEqual(env_file.read_text(), "ALARMA_AS_OF=2026-11-30\n")
                summary = summary_file.read_text()
                self.assertIn("31.082 s", summary)
                self.assertIn("sin_confirmar", summary)
                self.assertNotIn("privado", summary)
                self.assertNotIn("browser_usage", json.loads(Path(folder, "data.json").read_text()))

    def setUp(self):
        self.now = datetime(2026, 12, 14, 1, tzinfo=timezone.utc)
        self.dates = window("2026-12-13")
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

    def test_remote_only_with_no_credentials_for_panel_or_static_citations(self):
        def reader(command, **kwargs):
            self.assertEqual(command[-7:], self.dates)
            self.assertIn("alarma_browser_run.mjs", command[1])
            self.assertEqual(set(kwargs["env"]) - {"PATH"}, {"CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_BROWSER_RUN_TOKEN"})
            self.assertNotIn("token", str(command))
            Path(command[2]).write_text(json.dumps({"items": self.rows, "attempts": 1}))
        with patch.dict("os.environ", GH_TOKEN="privado", DIOCESIS_PASSWORD="privado",
                        CLOUDFLARE_ACCOUNT_ID="account", CLOUDFLARE_BROWSER_RUN_TOKEN="token"):
            payload = collect(self.now, run=reader)
        rows = payload["items"]
        self.assertNotIn("privado", str(payload))
        self.assertEqual([r["date"] for r in rows], self.dates)
        self.assertEqual(rows[2]["citation"], "Lc 7,19-23")
        self.assertTrue(all(r["acquisition"] == "browser_run" for r in rows))

    def test_stale_duplicate_wrong_day_and_external_origins_are_rejected(self):
        self.rows[0]["heading"] = self.rows[1]["heading"]
        self.rows.append(self.rows[1])
        self.rows[2]["extracted_at"] = (self.now - timedelta(hours=3)).isoformat()
        self.rows[3]["source"] = "https://elsewhere.invalid/"
        rows = prepare({"items": self.rows}, self.now)["items"]
        self.assertEqual(sum(bool(r.get("citation")) for r in rows), 3)
        self.assertEqual(rows[1]["reason"], "ordo_fecha_duplicada")

    def test_no_automatic_site_switch_or_partial_loss(self):
        partial = self.rows[:2] + [dict(date=self.dates[2], status="sin_verificar",
                                      attempts=1, reason="cloudflare_desafio")]
        rows = prepare({"items": partial}, self.now)["items"]
        self.assertEqual(len(rows), 7)
        self.assertTrue(rows[1]["citation"])
        self.assertEqual(rows[2]["reason"], "cloudflare_desafio")
        self.assertFalse(rows[-1].get("citation"))
        failed = collect(self.now, run=Mock(side_effect=FileNotFoundError()))
        self.assertEqual(len(failed["items"]), 7)
        self.assertFalse(any(row.get("citation") for row in failed["items"]))

    def test_bounded_metadata_and_no_setup_are_separate_from_calendar_gaps(self):
        self.rows[0].update(season="Tiempo de Adviento", season_headings=["13 diciembre, domingo. Adviento",
                           self.rows[0]["heading"]])
        self.rows[1].update(season="Tiempo de Adviento", season_headings=["privado"] * 20)
        rows = prepare({"items": self.rows}, self.now)["items"]
        self.assertEqual(rows[0]["season_headings"], self.rows[0]["season_headings"])
        self.assertFalse(rows[1].get("season_headings"))
        self.assertTrue(rows[1]["citation"])
        self.assertNotIn("privado", str(rows))
        failed = prepare({"items": [], "reason": "browser_run_no_configurado", "attempts": 0}, self.now)
        self.assertTrue(all(row["reason"] == "browser_run_no_configurado" and row["attempts"] == 0
                            for row in failed["items"]))
