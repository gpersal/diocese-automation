from pathlib import Path
import subprocess
import unittest


CHECK = Path(__file__).resolve().parents[1] / "scripts" / "alarma_access_failed.sh"


class PanelAccessTest(unittest.TestCase):
    def test_skips_second_retry_budget_only_for_access_failures(self):
        for reason, skip in (
            ("inicio_sesion_no_confirmado:abrir_formulario,tiempo_agotado", True),
            ("secrets_no_disponibles", True),
            ("http_403", True),
            ("http_401", True),
            ("http_503", False),
            ("error_de_lectura", False),
            ("tiempo_agotado", False),
            ("ok", False),
            ("", False),
        ):
            with self.subTest(reason=reason):
                result = subprocess.run(["bash", str(CHECK), reason], capture_output=True, text=True)
                self.assertEqual(result.returncode, 0 if skip else 1)
                self.assertEqual(result.stdout + result.stderr, "")
