from datetime import date
from pathlib import Path
import sys
import unittest
from urllib.error import HTTPError
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from diocesis_publicada import ORIGIN, NoRedirect, fetch, observe, summarize


TARGET = "2026-12-10"
ROOT = "/pastoral/espiritualidad"
GOSPEL = f"""<main class="w-full"><main class="my-12 content">
<h3>Ejemplo del Evangelio</h3>
<h5>Texto del Evangelio<br/><span>Mateo 11, 11-15 - Adviento</span></h5>
<a href="{ROOT}/santo-del-dia?date={TARGET}">Santo</a>
</main></main>"""
SAINT = f"""<main class="content"><h3>La Santa Casa de Loreto</h3>
<h4>¡Ruega por nosotros!</h4><a href="{ROOT}/evangelio-del-dia?date={TARGET}">Evangelio</a></main>"""


class PublicAssignmentTest(unittest.TestCase):
    def test_accepts_exact_dated_assignment(self):
        self.assertEqual(observe("evangelios", TARGET, GOSPEL), ("publicado", "mt11,11-15"))
        self.assertEqual(observe("santos", TARGET, SAINT), ("publicado", "la santa casa de loreto"))
        self.assertEqual(observe("evangelios", "2026-12-11", GOSPEL), ("fecha_no_confirmada", ""))
        self.assertEqual(observe("santos", "2026-12-11", SAINT), ("fecha_no_confirmada", ""))

    def test_only_known_empty_view_counts_as_unassigned(self):
        empty = """<main class="content">
        <h3>Lo sentimos, aún no se ha asignado un evangelio para este día</h3></main>"""
        self.assertEqual(observe("evangelios", TARGET, empty), ("sin_asignacion_publica", ""))
        self.assertEqual(observe("evangelios", TARGET, "<h3>Lo sentimos</h3>"), ("vista_no_reconocida", ""))
        self.assertEqual(observe("evangelios", TARGET, GOSPEL + GOSPEL), ("vista_no_reconocida", ""))

    def test_summary_reports_public_discrepancy_without_declaring_absence(self):
        report = {"items": [{"date": TARGET, "kind": "evangelios", "key": "mt11,11-16",
                             "admin_ids": ["test-private"], "status": "sin_verificar"}]}

        def fake(kind, _):
            return ("publicado", "mt11,11-15") if kind == "evangelios" else ("sin_asignacion_publica", "")

        summary = summarize(date(2026, 12, 9), 1, report, fake)
        self.assertIn("no coincide; revisar", summary)
        self.assertIn("sin_asignacion_publica", summary)
        self.assertNotIn("faltante", summary)
        self.assertNotIn("test-private", summary)
        self.assertEqual(report["items"][0]["status"], "sin_verificar")

    @patch("diocesis_publicada.build_opener")
    def test_redirect_is_never_a_public_assignment(self, opener):
        url = ORIGIN + ROOT + "/evangelio-del-dia?date=" + TARGET
        opener.return_value.open.side_effect = HTTPError(url, 302, "", {}, None)
        self.assertEqual(fetch("evangelios", TARGET), ("http_302", ""))
        self.assertIs(opener.call_args.args[0], NoRedirect)
        self.assertEqual(opener.return_value.open.call_args.args[0].full_url, url)
