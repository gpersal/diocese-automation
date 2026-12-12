from __future__ import annotations

import importlib.util
from pathlib import Path
import sys
import unittest


ROOT = Path(__file__).resolve().parents[1]
MODULE_PATH = ROOT / "scripts" / "fase1_santos.py"
SPEC = importlib.util.spec_from_file_location("fase1_santos", MODULE_PATH)
fase1 = importlib.util.module_from_spec(SPEC)
assert SPEC.loader is not None
sys.modules[SPEC.name] = fase1
SPEC.loader.exec_module(fase1)


MONTH_HTML = """
<html>
  <body>
    <ul>
      <li>
        <a href="https://www.aciprensa.com/santo/596/san-justino-18412">San Justino</a><br />
        1 junio
      </li>
      <li>
        <a href="/santo/597/beato-juan-bautista-scalabrini-11269">Beato Juan Bautista Scalabrini</a><br />
        1 junio
      </li>
    </ul>
    <a href="https://www.aciprensa.com/santos/mes/6?page=2" rel="next">Siguiente</a>
  </body>
</html>
"""


DETAIL_HTML = """
<html>
  <body>
    <h1 class="page-title">San Justino<span>Día festivo: 1 junio</span></h1>
    <div class="page-content">
      <p><img src="/santos/images/SanJustino-1Junio.jpg" width="590" height="328"></p>
      <p><em>La oración y la acción de gracias son lo que más agrada a Dios</em></p>
      <p>San Justino nació alrededor del año 100.</p>
    </div>
  </body>
</html>
"""


class Fase1SantosTest(unittest.TestCase):
    def test_parse_month_saints_extracts_candidates(self) -> None:
        saints = fase1.parse_month_saints(MONTH_HTML)

        self.assertEqual(len(saints), 2)
        self.assertEqual(saints[0].aci_id, 596)
        self.assertEqual(saints[0].slug, "san-justino-18412")
        self.assertEqual(saints[0].name, "San Justino")
        self.assertEqual(saints[0].feast_day, 1)
        self.assertEqual(saints[0].feast_month, 6)
        self.assertEqual(
            saints[1].source_url,
            "https://www.aciprensa.com/santo/597/beato-juan-bautista-scalabrini-11269",
        )

    def test_extract_next_page_url(self) -> None:
        self.assertEqual(
            fase1.extract_next_page_url(MONTH_HTML),
            "https://www.aciprensa.com/santos/mes/6?page=2",
        )

    def test_parse_saint_detail_extracts_title_content_and_image(self) -> None:
        detail = fase1.parse_saint_detail(
            DETAIL_HTML,
            "https://www.aciprensa.com/santo/596/san-justino-18412",
        )

        self.assertEqual(detail["name"], "San Justino")
        self.assertIn("San Justino nació", detail["content_text"])
        self.assertEqual(
            detail["image_url"],
            "https://www.aciprensa.com/santos/images/SanJustino-1Junio.jpg",
        )

    def test_deterministic_selection_is_stable(self) -> None:
        candidates = fase1.parse_month_saints(MONTH_HTML)

        first = fase1.deterministic_selected("2026-06-01", candidates)
        second = fase1.deterministic_selected("2026-06-01", list(reversed(candidates)))

        self.assertIsNotNone(first)
        self.assertIsNotNone(second)
        self.assertEqual(first.aci_id, second.aci_id)

    def test_selection_prefers_candidates_with_content_text(self) -> None:
        candidates = [
            fase1.SaintCandidate(
                aci_id=10,
                slug="sin-detalle",
                name="Santo sin detalle",
                source_url="https://example.com/10",
                feast_day=15,
                feast_month=6,
                content_text="",
            ),
            fase1.SaintCandidate(
                aci_id=20,
                slug="con-detalle",
                name="Santo con detalle",
                source_url="https://example.com/20",
                feast_day=15,
                feast_month=6,
                content_text="Bio disponible",
            ),
        ]

        selected = fase1.deterministic_selected("2026-06-15", candidates)

        self.assertIsNotNone(selected)
        self.assertEqual(selected.aci_id, 20)

    def test_build_payload_from_candidates(self) -> None:
        base_candidates = fase1.parse_month_saints(MONTH_HTML)
        detailed_candidates = [
            fase1.SaintCandidate(
                aci_id=item.aci_id,
                slug=item.slug,
                name=item.name,
                source_url=item.source_url,
                feast_day=item.feast_day,
                feast_month=item.feast_month,
                content_html="<p>Bio</p>",
                content_text="Bio",
                image_url="https://example.com/image.jpg",
            )
            for item in base_candidates
        ]

        payload = fase1.build_payload_from_candidates(
            start_date="2026-06-01",
            days_ahead=1,
            dry_run=True,
            by_date={
                "2026-06-01": detailed_candidates,
                "2026-06-02": [],
            },
        )

        self.assertEqual(payload["schema_version"], "fase1.santos.v1")
        self.assertEqual(payload["items"][0]["status"], "ready")
        self.assertEqual(len(payload["items"][0]["candidates"]), 2)
        self.assertIsNotNone(payload["items"][0]["selected"])
        self.assertEqual(payload["items"][1]["status"], "optional_missing")
        self.assertEqual(payload["summary"]["candidate_count"], 2)


if __name__ == "__main__":
    unittest.main()
