from datetime import date
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from alarma_cec_cobertura import count_candidates


class CecCoverageTest(unittest.TestCase):
    def test_only_unique_dated_and_valid_candidates_count(self):
        valid = {"date": "2026-12-10", "citation_raw": "Mt 11, 11-15",
                 "link": "https://www.cec.org.co/evangelio-diario/ejemplo"}
        data = [valid, {**valid, "date": "2026-12-11"}, {**valid, "date": "2026-12-11"},
                {**valid, "date": "2026-12-12", "link": "https://example.org/evangelio-diario/ejemplo"},
                {**valid, "date": "2026-12-09"}]
        self.assertEqual(count_candidates({"source": "cec", "items": data}, date(2026, 12, 9), 3), 1)
        self.assertEqual(count_candidates({"source": "other", "items": data}, date(2026, 12, 9), 3), 0)
        self.assertEqual(count_candidates({"source": "cec", "items": []}, date(2026, 12, 9), 3), 0)
