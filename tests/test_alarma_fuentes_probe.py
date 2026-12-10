from datetime import date
from pathlib import Path
import json
import subprocess
import sys
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPTS))
from alarma_fuentes_probe import check_window
from cec_evangelio_scraper import CEC_RSS_URL


BASE = date(2026, 12, 9)
LINK = "https://www.cec.org.co/evangelio-diario/ejemplo"


def from_cec(day):
    return {
        "date": f"2026-12-{day}",
        "title": f"{day} de Diciembre del 2026 | Lectura del santo Evangelio según San Mateo Mt 11, 16-19",
        "link": LINK,
        "citation_raw": "Mt 11, 16-19",
    }


class SourceProbeTest(unittest.TestCase):
    def test_partial_ordo_combines_with_unequivocal_cec(self):
        ordo = {"items": [{"date": "2026-12-10", "sections": {"Evangelio": "Mt 11, 11-15\nTexto"}}]}
        cec = {"source": "cec", "rss": CEC_RSS_URL, "items": [from_cec(10), from_cec(11)]}
        first, second, third = check_window(BASE, 3, ordo, cec)
        self.assertEqual(first[:4], ("2026-12-10", "Mt 11, 11-15", "ordo", None))
        self.assertEqual(second, ("2026-12-11", "Mt 11, 16-19", "cec_oficial", None, LINK))
        self.assertEqual(third, ("2026-12-12", "", "no_verificada", "fuente_no_verificada", None))

    def test_ambiguity_cannot_be_hidden_by_another_source(self):
        ordo_item = {"date": "2026-12-10", "sections": {"Evangelio": "Mt 11, 11-15"}}
        ordo = {"items": [ordo_item, ordo_item]}
        cec = {"source": "cec", "rss": CEC_RSS_URL, "items": [from_cec(10), from_cec(11), from_cec(11)]}
        self.assertEqual([row[3] for row in check_window(BASE, 2, ordo, cec)],
                         ["ordo_fecha_duplicada", "cec_datos_no_validos"])

    def test_cli_reports_final_status_with_missing_and_complete_inputs(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ordo, cec = root / "ordo.json", root / "cec.json"
            cec.write_text("{", encoding="utf-8")
            command = [sys.executable, str(SCRIPTS / "alarma_fuentes_probe.py"), "--as-of", BASE.isoformat(),
                       "--ordo", str(ordo), "--cec", str(cec)]
            missing = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(missing.returncode, 1)
            self.assertIn("0/3 fechas verificadas", missing.stdout)
            self.assertIn("Ordo: sin salida", missing.stdout)
            self.assertIn("CEC: salida ilegible", missing.stdout)
            cec.write_text(json.dumps({"source": "cec", "rss": CEC_RSS_URL,
                                       "items": [from_cec(day) for day in (10, 11, 12)]}), encoding="utf-8")
            complete = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(complete.returncode, 0, complete.stderr)
            self.assertIn("3/3 fechas verificadas", complete.stdout)
            self.assertEqual(complete.stdout.count("cec_oficial"), 3)

    def test_successful_read_without_complete_citations_needs_fallback(self):
        with tempfile.TemporaryDirectory() as tmp:
            ordo = Path(tmp) / "ordo.json"
            command = [sys.executable, str(SCRIPTS / "alarma_fuentes_probe.py"), "--as-of", BASE.isoformat(),
                       "--days", "2", "--ordo", str(ordo)]
            entry = {"date": "2026-12-10", "sections": {"Evangelio": "Mt 11, 11-15"}}
            items = [entry, {"date": "2026-12-11", "sections": {"Evangelio": "Ver lecturas"}}]
            ordo.write_text(json.dumps({"source": "ordo-ui-playwright", "items": items}), encoding="utf-8")
            partial = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(partial.returncode, 1, partial.stderr)
            self.assertIn("1/2 fechas verificadas", partial.stdout)
            items[1]["sections"]["Evangelio"] = "Mt 11, 16-19"
            ordo.write_text(json.dumps({"source": "ordo-ui-playwright", "items": items}), encoding="utf-8")
            complete = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(complete.returncode, 0, complete.stderr)
            self.assertIn("2/2 fechas verificadas", complete.stdout)
