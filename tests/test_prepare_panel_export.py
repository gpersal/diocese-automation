from datetime import datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from alarma_dios_hoy import build_report, editorial_notices
from prepare_panel_export import prepare


class PanelExportTest(unittest.TestCase):
    exported = datetime.fromisoformat("2026-12-09T07:30:00-05:00")

    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.sources = {kind: root / f"{kind}.csv" for kind in ("evangelios", "santos")}
        self.sources["evangelios"].write_text(
            'admin_id,title,reference,according_to,content\n101,Ejemplo,"Mt 11, 11-15",San Mateo,omitido\n',
            encoding="utf-8",
        )
        self.sources["santos"].write_text("admin_id,name\n102,San Ejemplo\n", encoding="utf-8")
        self.totals = {"evangelios": 1, "santos": 1}

    def report(self, panel):
        return build_report(
            "2026-12-09",
            {"items": [{"date": "2026-12-10", "sections": {"Evangelio": "Mt 11, 11-15"}}]},
            {"items": [{"date": "2026-12-10", "candidates": [{"name": "Santa Distinta"}]}]},
            panel,
            window=[1],
        )

    def test_reconciled_export_integrates_with_the_alarm_without_private_columns(self):
        panel = prepare(self.sources, self.totals, self.exported)
        self.assertNotIn("content", panel["evangelios"][0])
        report = self.report(panel)
        self.assertEqual([row["status"] for row in report["items"]], ["encontrado", "faltante"])
        self.assertEqual(report["summary"]["verification_status"], "verified")
        self.assertNotIn("admin_ids", editorial_notices(report)[0])

    def test_rejects_unreconciled_total_and_duplicate_ids_or_invalid_identity(self):
        with self.assertRaisesRegex(ValueError, "total declarado"):
            prepare(self.sources, {**self.totals, "santos": 2}, self.exported)
        for rows in ("102,San Ejemplo\n102,San Distinto\n", "102,San Ejemplo\n103,\n"):
            self.sources["santos"].write_text("admin_id,name\n" + rows, encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "IDs repetidos o identidades"):
                prepare(self.sources, {**self.totals, "santos": 2}, self.exported)

    def test_previous_day_export_is_not_used_as_evidence(self):
        panel = prepare(self.sources, self.totals, self.exported - timedelta(days=1))
        report = self.report(panel)
        self.assertTrue(all(row["status"] == "sin_verificar" for row in report["items"]))
        self.assertEqual(report["inventory"]["santos"]["diagnostic"], "exportacion_desactualizada")
        self.assertEqual(editorial_notices(report), [])
