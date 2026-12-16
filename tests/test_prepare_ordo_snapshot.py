from datetime import date
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from prepare_ordo_snapshot import make_snapshot, validate_snapshot


class PrepareSnapshotTest(unittest.TestCase):
    as_of = date(2026, 12, 9)
    row = {"date": "2026-12-10", "header": "Jueves",
           "sections": {"Evangelio": "Mt 11, 11-15\nTexto completo", "Salmo": "Texto"}}

    def test_exports_only_citation_for_each_requested_day(self):
        payload = {"source": "ordo-ui-playwright", "items": [self.row]}
        result = make_snapshot(payload, self.as_of, 1)
        self.assertEqual(result["verified_on"], "2026-12-09")
        self.assertEqual(result["items"], [
            {"date": "2026-12-10", "sections": {"Evangelio": "Mt 11, 11-15"}}
        ])

    def test_rejects_duplicate_missing_or_unofficial_readings(self):
        for payload in (
            {"source": "ordo-ui-playwright", "items": [self.row, self.row]},
            {"source": "ordo-ui-playwright", "items": []},
            {"source": "cec", "items": [self.row]},
        ):
            with self.subTest(payload=payload), self.assertRaises(ValueError):
                make_snapshot(payload, self.as_of, 1)

    def test_validate_requires_exact_window_without_reading_text(self):
        snapshot = make_snapshot({"source": "ordo-ui-playwright", "items": [self.row]}, self.as_of, 1)
        self.assertEqual(validate_snapshot(snapshot, self.as_of, 1), snapshot)
        for bad, date_arg, days in (
            ({**snapshot, "items": [self.row]}, self.as_of, 1),
            (snapshot, date(2026, 12, 10), 1),
            (snapshot, self.as_of, 2),
        ):
            with self.subTest(bad=bad, date_arg=date_arg, days=days), self.assertRaises(ValueError):
                validate_snapshot(bad, date_arg, days)
