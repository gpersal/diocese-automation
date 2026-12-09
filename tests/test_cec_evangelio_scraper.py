from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from cec_evangelio_scraper import CEC_RSS_URL, fetch_cec_items


class CecCitationTest(unittest.TestCase):
    @patch("cec_evangelio_scraper._http_get")
    def test_calendar_year_and_citation_only(self, get):
        get.return_value = b"""<rss><channel><item>
        <title>01 de Enero del 2027 | San Lucas Lc 2, 16-21</title>
        <link>https://www.cec.org.co/evangelio-diario/ejemplo</link>
        <pubDate>Thu, 31 Dec 2026 20:00:00 +0000</pubDate>
        </item><item>
        <title>02 de Enero del 2027 | San Juan Jn 1, 19-28</title>
        <link>https://example.test/evangelio-diario/no-cec</link>
        <pubDate>Thu, 31 Dec 2026 20:00:00 +0000</pubDate>
        </item></channel></rss>"""
        result = fetch_cec_items("2027-01-01", 1, citation_only=True)
        self.assertEqual([(r.iso_date, r.citation_raw) for r in result], [("2027-01-01", "Lc 2, 16-21")])
        self.assertEqual(result[0].content_text, "")
        get.assert_called_once_with(CEC_RSS_URL)
