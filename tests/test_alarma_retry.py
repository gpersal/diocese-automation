import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


WRAPPER = Path(__file__).resolve().parents[1] / "scripts" / "alarma_retry.sh"
TIMEOUT = shutil.which("timeout") or shutil.which("gtimeout")


@unittest.skipUnless(TIMEOUT, "GNU timeout is available on the Actions runner")
class AlarmRetryTest(unittest.TestCase):
    def run_retry(self, program, limit="3s"):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "timeout").symlink_to(TIMEOUT)
            (root / "sleep").write_text("#!/bin/sh\nexit 0\n")
            (root / "sleep").chmod(0o755)
            summary = root / "summary.md"
            output = root / "outputs"
            result = subprocess.run(
                ["bash", str(WRAPPER), "Ordo", limit, sys.executable, "-c", program],
                cwd=root,
                env={**os.environ, "PATH": f"{root}{os.pathsep}{os.environ['PATH']}",
                     "GITHUB_STEP_SUMMARY": str(summary), "GITHUB_OUTPUT": str(output)},
                capture_output=True,
                text=True,
                timeout=12,
            )
            evidence = summary.read_text()
            outputs = output.read_text()
            self.assertNotIn("private", evidence + result.stdout + result.stderr + outputs)
            attempts = result.stdout.count("intento ")
            self.assertIn(f"intentos={attempts}\n", outputs)
            self.assertIn(f"ultimo_motivo={evidence.split(chr(96))[-2]}\n", outputs)
            return result, evidence

    def test_third_attempt_can_recover(self):
        program = (
            "from pathlib import Path\n"
            "p = Path('attempts')\n"
            "n = int(p.read_text()) + 1 if p.exists() else 1\n"
            "p.write_text(str(n))\n"
            "print('private details: HTTP 503' if n < 3 else 'private response')\n"
            "raise SystemExit(n < 3)\n"
        )
        result, evidence = self.run_retry(program)
        self.assertEqual(result.returncode, 0)
        self.assertEqual(evidence.splitlines(), [
            "- Ordo, intento 1/3: `http_503`",
            "- Ordo, intento 2/3: `http_503`",
            "- Ordo, intento 3/3: `ok`",
        ])

    def test_forbidden_is_not_retried(self):
        result, evidence = self.run_retry("print('private: HTTP 403'); raise SystemExit(1)")
        self.assertEqual(result.returncode, 1)
        self.assertEqual(evidence, "- Ordo, intento 1/3: `http_403`\n")

    def test_timeout_exhaustion_remains_visible(self):
        result, evidence = self.run_retry("import time; time.sleep(30)", "0.2s")
        self.assertEqual(result.returncode, 124)
        self.assertEqual(evidence.count("`tiempo_agotado`"), 3)
