import json
from pathlib import Path
import stat
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from panel_reference_audit import audit, citation_bucket, write_private_review


class ReferenceAuditTest(unittest.TestCase):
    def test_private_packet_is_minimized_and_never_overwrites(self):
        panel = {"source": "fixtures", "evangelios": [
            {"admin_id": "a", "reference": "Mt 11, 11-15"},
            {"admin_id": "b", "title": "Example", "reference": "", "content": "not needed"},
        ]}
        with tempfile.TemporaryDirectory() as temp, patch.dict("os.environ", {"GITHUB_ACTIONS": "false"}):
            output = Path(temp) / "private.json"
            write_private_review(panel, output)
            self.assertEqual(stat.S_IMODE(output.stat().st_mode), 0o600)
            payload = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(len(payload["evangelios"]), 1)
            self.assertEqual(payload["evangelios"][0]["admin_id"], "b")
            self.assertNotIn("content", payload["evangelios"][0])
            with self.assertRaises(FileExistsError):
                write_private_review(panel, output)

    @patch.dict("os.environ", {"GITHUB_ACTIONS": "true"})
    def test_private_packet_is_disabled_in_actions(self):
        with tempfile.TemporaryDirectory() as temp:
            output = Path(temp) / "private.json"
            with self.assertRaisesRegex(ValueError, "GitHub Actions"):
                write_private_review({}, output)
            self.assertFalse(output.exists())

    def test_distinguishes_known_failures_without_relaxing_coverage(self):
        examples = {
            "": "cita_no_extraida",
            "Mateo 11, 11-15 - Adviento": "cita_interpretable",
            "Mt 11, 11-15 o 11, 16-19": "variantes_o_barras",
            "Mt 11, 11-15 - Rótulo": "rotulo_no_reconocido",
            "Mt 11:11-15": "separador_capitulo_no_admitido",
            "Mt 11, 11+15": "segmentos_o_literales_no_admitidos",
            "Mt 11, 11,15": "sintaxis_no_reconocida",
            "Contenido sin cita": "inicio_no_reconocido",
        }
        for text, expected in examples.items():
            with self.subTest(expected=expected):
                self.assertEqual(citation_bucket(text), expected)

        rows = [{"admin_id": i, "reference": citation} for i, citation in enumerate(examples)]
        rows[0]["admin_id"] = "10000000-0000-4000-8000-000000000000"
        result = audit({"evangelios": rows})
        self.assertEqual(result["fichas_observadas"], len(examples))
        self.assertEqual(result["uuids_observados"], 1)
        self.assertTrue(all(result[bucket] == 1 for bucket in examples.values()))
        self.assertNotIn(rows[0]["admin_id"], str(result))
        self.assertNotIn("Rótulo", str(result))
