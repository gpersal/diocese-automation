from __future__ import annotations

import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "panel_index_playwright.mjs"


EVANGELIOS_HTML = """
<html>
  <body>
    <ul>
      <li>
        <h3>Parábola del sembrador</h3>
        <span>Mt 5, 38-42</span>
        <a href="/espiritualidad/evangelios/42/editar">Editar</a>
      </li>
    </ul>
  </body>
</html>
"""


SANTOS_HTML = """
<html>
  <body>
    <table>
      <tr>
        <td>San Justino</td>
        <td><a href="/espiritualidad/santos/7/editar">Editar</a></td>
      </tr>
    </table>
  </body>
</html>
"""


class PanelIndexPlaywrightFixtureTest(unittest.TestCase):
    def test_fixture_mode_generates_panel_index(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            evangelios_path = tmp_path / "evangelios.html"
            santos_path = tmp_path / "santos.html"
            out_path = tmp_path / "panel-index.json"
            evangelios_path.write_text(EVANGELIOS_HTML, encoding="utf-8")
            santos_path.write_text(SANTOS_HTML, encoding="utf-8")

            subprocess.run(
                [
                    "node",
                    str(SCRIPT),
                    "--fixture-evangelios-html",
                    str(evangelios_path),
                    "--fixture-santos-html",
                    str(santos_path),
                    "--out",
                    str(out_path),
                ],
                cwd=ROOT,
                check=True,
                text=True,
                capture_output=True,
            )

            data = json.loads(out_path.read_text(encoding="utf-8"))

        self.assertEqual(data["schema_version"], "panel.index.v1")
        self.assertEqual(data["source"], "fixtures")
        self.assertEqual(data["evangelios"][0]["admin_id"], 42)
        self.assertEqual(data["evangelios"][0]["reference"], "Mt 5,38-42")
        self.assertEqual(data["evangelios"][0]["according_to"], "San Mateo")
        self.assertEqual(data["santos"][0]["admin_id"], 7)
        self.assertEqual(data["santos"][0]["name"], "San Justino")

    def test_panel_mode_without_credentials_fails_before_browser_work(self) -> None:
        env = os.environ.copy()
        env.pop("DIOCESIS_USERNAME", None)
        env.pop("DIOCESIS_PASSWORD", None)
        result = subprocess.run(
            ["node", str(SCRIPT), "--max-items", "1"],
            cwd=ROOT,
            text=True,
            capture_output=True,
            env=env,
        )

        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Faltan variables de entorno", result.stderr)

    def test_pagination_requires_declared_total_and_preserves_citation(self) -> None:
        script = '''
          import { chromium } from "playwright";
          import { extractListFromPage } from "./scripts/panel_index_playwright.mjs";
          const url = "https://panel.example.test/espiritualidad/evangelios";
          const browser = await chromium.launch();
          try {
            const page = await browser.newPage();
            await page.route("https://panel.example.test/**", route => {
              const query = new URL(route.request().url()).searchParams;
              const id = query.has("page") ? 2 : 1;
              const total = query.has("noTotal") ? "" : `<p>Mostrando ${id} a ${id} de 2</p>`;
              const next = id === 1 ? `<a rel="next" href="?page=2${query.has("noTotal") ? "&noTotal=1" : ""}">Siguiente</a>` : "";
              const body = `<main>${total}<article><h3>Lectura</h3><p>Mateo 21, 23-27.29a</p>
                <a href="${url}/${id}/editar">Editar</a></article>${next}</main>`;
              return route.fulfill({ contentType: "text/html", body });
            });
            const full = await extractListFromPage(page, url, "evangelios", 10);
            const partial = await extractListFromPage(page, url + "?noTotal=1", "evangelios", 10);
            console.log(JSON.stringify({ full, partial }));
          } finally {
            await browser.close();
          }
        '''
        result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT,
                                text=True, capture_output=True, timeout=45)
        self.assertEqual(result.returncode, 0, result.stderr)
        payload = json.loads(result.stdout)
        self.assertTrue(payload["full"]["coverage"]["complete"])
        self.assertEqual([item["admin_id"] for item in payload["full"]["items"]], [1, 2])
        self.assertEqual(payload["full"]["items"][0]["reference"], "Mateo 21, 23-27.29a")
        self.assertFalse(payload["partial"]["coverage"]["complete"])


if __name__ == "__main__":
    unittest.main()
