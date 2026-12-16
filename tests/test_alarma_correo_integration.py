import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
WRAPPER = ROOT / "scripts" / "alarma_correo.sh"


class MailIntegrationTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name)
        shutil.copytree(ROOT / "scripts", self.directory / "scripts")
        shutil.copytree(ROOT / "docs" / "specs" / "contratos",
                        self.directory / "docs" / "specs" / "contratos")
        (self.directory / "scripts" / "sitecustomize.py").write_text(
            "from pathlib import Path\n"
            "import json\n"
            "import gmail_alarma\n"
            "def settings():\n"
            "    return ('sample',) * 5\n"
            "def capture(settings, subject, body):\n"
            "    with Path('captured.jsonl').open('a', encoding='utf-8') as output:\n"
            "        print(json.dumps({'subject': subject, 'body': body}), file=output)\n"
            "gmail_alarma.gmail_settings = settings\n"
            "gmail_alarma.send_email = capture\n"
            "def denied(*args, **kwargs):\n"
            "    raise AssertionError('Network not allowed in the integrated mail check')\n"
            "gmail_alarma.urlopen = denied\n",
            encoding="utf-8",
        )
        self.env = {
            "PATH": f"{Path(sys.executable).parent}{os.pathsep}{os.environ['PATH']}",
            "PYTHONPATH": str(self.directory / "scripts"),
            "CORREO": "avisos", "AVISOS": "", "VERIFICACION": "verified",
            "REVISION": "success", "ESTADO_EDITORIAL": "no_confirmed_issues",
            "FECHA_REVISION": "2026-12-09", "DIAS_REVISION": "3",
            "ETAPAS": "", "DETALLE_TECNICO": "",
            "GITHUB_SERVER_URL": "https://github.com", "GITHUB_REPOSITORY": "example/diocese",
            "GITHUB_RUN_ID": "12", "GITHUB_OUTPUT": str(self.directory / "outputs"),
        }

    def run_job(self, **overrides):
        return subprocess.run(["bash", str(WRAPPER)], cwd=self.directory, text=True,
                              env={**self.env, **overrides}, capture_output=True, timeout=10)

    def messages(self):
        output = self.directory / "captured.jsonl"
        return [json.loads(line) for line in output.read_text().splitlines()] if output.exists() else []

    def test_verified_empty_window_is_delivered_once(self):
        for expected in ("enviado", "sin_avisos_nuevos"):
            result = self.run_job()
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn(expected, result.stdout)
        self.assertEqual(len(self.messages()), 1)
        self.assertIn("Revision sin pendientes", self.messages()[0]["subject"])
        self.assertIn("2026-12-10 a 2026-12-12", self.messages()[0]["body"])

    def test_failed_review_never_sends_a_clear_confirmation(self):
        missing = {"date": "2026-12-10", "days_before": 1, "kind": "santos", "status": "faltante",
                   "key": "san ejemplo", "identity": "San Ejemplo", "deadline": "2026-12-08",
                   "module_url": "https://admin.diocesisdeneiva.org/espiritualidad/santos"}
        result = self.run_job(REVISION="failure", VERIFICACION="incomplete",
                              AVISOS=json.dumps({"as_of": "2026-12-09", "items": [missing]}),
                              ETAPAS='{"Ordo":{"outcome":"failure","attempts":1,"reason":"http_403"},'
                                     '"CEC":{"outcome":"success","attempts":1,"reason":"ok","candidate_days":0}}')
        self.assertEqual(result.returncode, 0, result.stderr)
        message, = self.messages()
        self.assertIn("Revision incompleta", message["subject"])
        self.assertIn("http_403", message["body"])
        self.assertIn("CEC: completado (1/3 intentos; ok); 0 de 3 fechas con cita candidata", message["body"])
        self.assertIn("San Ejemplo", message["body"])
        self.assertIn("https://github.com/example/diocese/actions/runs/12", message["body"])

    def test_summary_mode_does_not_call_mail_and_invalid_state_fails(self):
        self.assertEqual(self.run_job(CORREO="solo_resumen").returncode, 0)
        self.assertEqual(self.run_job(ESTADO_EDITORIAL="unknown").returncode, 1)
        self.assertEqual(self.messages(), [])
