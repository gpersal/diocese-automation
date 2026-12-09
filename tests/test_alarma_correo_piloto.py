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
        with redirect_stdout(StringIO()) as output:
            main(["--confirmar-envio"])
        send.assert_called_once_with(settings.return_value, *make_sample())
        self.assertIn("prueba_editorial_aceptada", output.getvalue())
