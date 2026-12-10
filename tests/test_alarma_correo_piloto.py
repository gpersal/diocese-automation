from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from alarma_correo_piloto import main, make_sample


class PilotMailTest(unittest.TestCase):
    @patch("alarma_correo_piloto.send_email")
    @patch("alarma_correo_piloto.gmail_settings")
    def test_default_preview_never_reads_credentials_or_sends(self, settings, send):
        with redirect_stdout(StringIO()) as output:
            main([])
        self.assertIn("[PRUEBA]", output.getvalue())
        self.assertIn("DATOS FICTICIOS", output.getvalue())
        settings.assert_not_called()
        send.assert_not_called()

    @patch("alarma_correo_piloto.send_email")
    @patch("alarma_correo_piloto.gmail_settings", return_value=("test",) * 5)
    def test_explicit_confirmation_sends_exactly_the_preview(self, settings, send):
        with redirect_stdout(StringIO()) as output, patch.dict("os.environ", {
            "GITHUB_ACTIONS": "true", "GITHUB_REF": "refs/heads/main", "GITHUB_RUN_ATTEMPT": "1",
        }):
            main(["--confirmar-envio"])
        send.assert_called_once_with(settings.return_value, *make_sample())
        self.assertIn("prueba_editorial_aceptada", output.getvalue())

    @patch("alarma_correo_piloto.send_email")
    @patch("alarma_correo_piloto.gmail_settings")
    def test_actions_retry_and_other_branch_are_rejected_before_reading_secrets(self, settings, send):
        for branch, attempt in (("refs/heads/main", "2"), ("refs/heads/codex/pilot", "1")):
            with self.subTest(branch=branch, attempt=attempt), patch.dict("os.environ", {
                "GITHUB_ACTIONS": "true", "GITHUB_REF": branch, "GITHUB_RUN_ATTEMPT": attempt,
            }):
                with self.assertRaises(SystemExit) as error:
                    main(["--confirmar-envio"])
                self.assertEqual(error.exception.code, 1)
        settings.assert_not_called()
        send.assert_not_called()
