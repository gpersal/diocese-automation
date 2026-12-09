import io
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
from urllib.error import HTTPError, URLError
from urllib.request import Request

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from gmail_alarma import GmailError, SEND_URL, TOKEN_URL, post_with_retries


def error(url, code, headers=None, body=b"{}"):
    return HTTPError(url, code, "", headers or {}, io.BytesIO(body))


class GmailRetryTests(unittest.TestCase):
    @patch("gmail_alarma.time.sleep")
    @patch("gmail_alarma.urlopen")
    def test_retries_token_renewal_then_uses_response(self, urlopen, sleep):
        ok = urlopen.return_value.__enter__.return_value
        ok.read.return_value = b'{"access_token":"sample"}'
        urlopen.side_effect = [URLError("private"), error(TOKEN_URL, 503), urlopen.return_value]
        self.assertEqual(post_with_retries(Request(TOKEN_URL), "renovacion"), {"access_token": "sample"})
        self.assertEqual([call.args for call in sleep.call_args_list], [(2,), (4,)])

    @patch("gmail_alarma.time.sleep")
    @patch("gmail_alarma.urlopen", side_effect=[error(SEND_URL, 429, {"Retry-After": "5"})] * 3)
    def test_retries_explicit_rate_limit_and_reports_exhaustion(self, urlopen, sleep):
        with self.assertRaisesRegex(GmailError, "HTTP 429.*3 intentos"):
            post_with_retries(Request(SEND_URL), "entrega")
        self.assertEqual(urlopen.call_count, 3)
        self.assertEqual([call.args for call in sleep.call_args_list], [(5,), (5,)])

    @patch("gmail_alarma.time.sleep")
    @patch("gmail_alarma.urlopen")
    def test_never_retries_ambiguous_send_or_invalid_authorization(self, urlopen, sleep):
        for failure in (URLError("private"), error(SEND_URL, 503)):
            urlopen.reset_mock(side_effect=True)
            urlopen.side_effect = failure
            with self.assertRaises(GmailError) as caught:
                post_with_retries(Request(SEND_URL), "entrega")
            self.assertTrue(caught.exception.unconfirmed)
            self.assertNotIn("private", str(caught.exception))
            urlopen.assert_called_once()

        urlopen.reset_mock(side_effect=True)
        urlopen.side_effect = error(TOKEN_URL, 400, body=b'{"error":"invalid_grant"}')
        with self.assertRaisesRegex(GmailError, "Reautoriza"):
            post_with_retries(Request(TOKEN_URL), "renovacion")
        urlopen.assert_called_once()
        sleep.assert_not_called()

    @patch("gmail_alarma.time.sleep")
    @patch("gmail_alarma.urlopen", side_effect=error(SEND_URL, 429, {"Retry-After": "120"}))
    def test_long_maintenance_window_does_not_retry_early(self, urlopen, sleep):
        with self.assertRaisesRegex(GmailError, "mas de 30 segundos"):
            post_with_retries(Request(SEND_URL), "entrega")
        urlopen.assert_called_once()
        sleep.assert_not_called()


if __name__ == "__main__":
    unittest.main()
