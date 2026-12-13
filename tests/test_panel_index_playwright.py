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
    def test_detail_only_accepts_explicit_evangelist_declaration(self) -> None:
        script = '''
          import { chromium } from "playwright";
          import { readDeclaredBooks } from "./scripts/panel_index_playwright.mjs";
          const origin = "https://panel.example.test";
          const browser = await chromium.launch();
          try {
            const page = await browser.newPage();
            const visited = [];
            await page.route(origin + "/**", route => {
              const path = new URL(route.request().url()).pathname;
              visited.push(path);
              const label = path.endsWith("/1") ? "Del santo Evangelio según San Juan" :
                path.endsWith("/4") ? "Del santo Evangelio según San Lucas</span><p>Cita: Lucas 2,1-4</p><span>" :
                path.endsWith("/5") ? "Del santo Evangelio según San Lucas</span><p>Cita: Mateo 2,1-4</p><span>" :
                "Una reflexión de Juan";
              return route.fulfill({contentType:"text/html; charset=utf-8",
                body:`<main><h1>Evangelio</h1><div><span>${label}</span></div></main>`});
            });
            const rows = [1,2,3,4,5].map(id => ({admin_id:id, reference:"", detail_path:`/espiritualidad/evangelios/${id}`}));
            rows[2].detail_path += "/editar";
            await readDeclaredBooks(page, {evangelios:rows}, origin);
            console.log(JSON.stringify({visited, books: rows.map(row => row.declared_book || ""),
              references: rows.map(row => row.reference)}));
          } finally { await browser.close(); }
        '''
        result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), {"visited": [
            "/espiritualidad/evangelios/1", "/espiritualidad/evangelios/2",
            "/espiritualidad/evangelios/4", "/espiritualidad/evangelios/5",
        ], "books": ["juan", "", "", "lucas", ""],
            "references": ["", "", "", "Lucas 2,1-4", ""]})

    def test_preserves_uuid_and_numeric_ids_in_the_readonly_browser(self) -> None:
        script = '''
          import { chromium } from "playwright";
          import { readListPage } from "./scripts/panel_index_playwright.mjs";
          const url = "https://panel.example.test/espiritualidad/evangelios";
          const browser = await chromium.launch();
          const card = (href) => `<li><h3>Lectura</h3><p>Mt 1, 1-5</p><a href="${href}">Editar</a></li>`;
          try {
            const page = await browser.newPage();
            await page.route("https://panel.example.test/**", route => route.fulfill({
              contentType: "text/html",
              body: "<main><ul>" + [
                "/espiritualidad/evangelios/12345678-1abc-4def-8eee-1234567890ab/editar",
                "/espiritualidad/evangelios/12345678-2abc-4def-8eee-1234567890ab/editar",
                "/espiritualidad/evangelios/12345678/editar",
                "/espiritualidad/evangelios/12345678-falso/editar",
                "/espiritualidad/evangelios/9007199254740993/editar",
                "https://externo.example.test/espiritualidad/evangelios/99/editar",
                "/otros?ref=/espiritualidad/evangelios/88",
              ].map(card).join("") + "</ul></main>",
            }));
            await page.goto(url);
            const view = await readListPage(page, "evangelios");
            console.log(JSON.stringify(view.rows.map(({admin_id}) => admin_id)));
          } finally {
            await browser.close();
          }
        '''
        result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), [
            "12345678-1abc-4def-8eee-1234567890ab",
            "12345678-2abc-4def-8eee-1234567890ab",
            12345678,
            "9007199254740993",
        ])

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

    def test_all_numbered_pages_are_read_without_a_declared_total(self) -> None:
        script = '''
          import { chromium } from "playwright";
          import { extractListFromPage } from "./scripts/panel_index_playwright.mjs";
          const url = "https://panel.example.test/espiritualidad/santos";
          const browser = await chromium.launch();
          try {
            const page = await browser.newPage();
            await page.route("https://panel.example.test/**", route => {
              const q = new URL(route.request().url()).searchParams;
              const n = Number(q.get("page") || 1);
              const numbers = n === 1 ? [1, 2, 3] : [2, 3];
              const overlap = q.has("overlap");
              const numbered = numbers.map(i => `<a href="?page=${i}${overlap ? '&overlap=1' : ''}">${i}</a>`).join("");
              const rows = (overlap && n === 2 ? [1, 2] : [n]).map(id =>
                `<article><h3>Santo ${id}</h3><a href="${url}/${id}/editar">Editar</a></article>`).join("");
              const body = `<main>${rows}${numbered}</main>`;
              return route.fulfill({ contentType: "text/html", body });
            });
            const full = await extractListFromPage(page, url, "santos", 10);
            const limited = await extractListFromPage(page, url, "santos", 2);
            const overlap = await extractListFromPage(page, url + "?overlap=1", "santos", 10);
            console.log(JSON.stringify({ full, limited, overlap }));
          } finally {
            await browser.close();
          }
        '''
        result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT,
                                text=True, capture_output=True, timeout=45)
        self.assertEqual(result.returncode, 0, result.stderr)
        payload = json.loads(result.stdout)
        self.assertEqual([item["admin_id"] for item in payload["full"]["items"]], [1, 2, 3])
        self.assertEqual(payload["full"]["coverage"], {"complete": True, "expected_total": 3,
                                                       "reason": "numbered_pages_exhausted"})
        self.assertFalse(payload["limited"]["coverage"]["complete"])
        self.assertEqual(len(payload["overlap"]["items"]), 3)
        self.assertEqual(payload["overlap"]["coverage"]["reason"], "repeated_catalogue_records")
        self.assertFalse(payload["overlap"]["coverage"]["complete"])

    def test_catalogue_waits_for_stable_page_after_partial_render(self) -> None:
        script = '''
          import { chromium } from "playwright";
          import { extractListFromPage } from "./scripts/panel_index_playwright.mjs";
          const url = "https://panel.example.test/espiritualidad/santos";
          const browser = await chromium.launch();
          try {
            const page = await browser.newPage();
            await page.route("https://panel.example.test/**", route => {
              const two = new URL(route.request().url()).searchParams.has("page");
              const row = id => `<article><h3>Santo ${id}</h3><a href="${url}/${id}/editar">Editar</a></article>`;
              const body = two
                ? `<main aria-busy="true">${row(1)}${row(2)}<a href="?">1</a><a href="?page=2">2</a></main>
                  <script>setTimeout(() => {
                    const row = document.querySelector('article');
                    row.remove();
                    document.querySelector('main').removeAttribute('aria-busy');
                  }, 800)</script>`
                : `<main>${row(1)}<a href="?">1</a><a href="?page=2">2</a></main>`;
              return route.fulfill({ contentType: "text/html", body });
            });
            const full = await extractListFromPage(page, url, "santos", 10);
            console.log(JSON.stringify(full));
          } finally {
            await browser.close();
          }
        '''
        result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT,
                                text=True, capture_output=True, timeout=45)
        self.assertEqual(result.returncode, 0, result.stderr)
        payload = json.loads(result.stdout)
        self.assertEqual([item["admin_id"] for item in payload["items"]], [1, 2])
        self.assertTrue(payload["coverage"]["complete"])

    def test_catalogue_recovers_after_a_transient_response(self) -> None:
        script = '''
          import { chromium } from "playwright";
          import { readCatalogues } from "./scripts/panel_index_playwright.mjs";
          const origin = "https://panel.example.test";
          const urls = Object.fromEntries(["evangelios", "santos"].map(k => [k, `${origin}/espiritualidad/${k}`]));
          const browser = await chromium.launch();
          let calls = 0;
          try {
            const page = await browser.newPage();
            await page.route(`${origin}/**`, route => {
              if (route.request().url() === urls.santos && ++calls === 1) return route.fulfill({ status: 503 });
              return route.fulfill({ contentType: "text/html", body: "<main>Total: 0</main>" });
            });
            const report = await readCatalogues(page, urls, 10, undefined, 2);
            console.log(JSON.stringify({ report, calls }));
          } finally {
            await browser.close();
          }
        '''
        result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT,
                                text=True, capture_output=True, timeout=45)
        self.assertEqual(result.returncode, 0, result.stderr)
        payload = json.loads(result.stdout)
        self.assertEqual(payload["calls"], 2)
        self.assertEqual(payload["report"]["summary"]["errors"], [])
        self.assertTrue(payload["report"]["coverage"]["santos"]["complete"])

    def test_targeted_search_reads_updated_card_without_url_change(self) -> None:
        script = '''
          import { chromium } from "playwright";
          import { search } from "./scripts/panel_targeted_search.mjs";
          const url = "https://admin.diocesisdeneiva.org/espiritualidad/santos";
          const browser = await chromium.launch();
          try {
            const page = await browser.newPage();
            await page.route("https://admin.diocesisdeneiva.org/**", route => route.fulfill({
              contentType: "text/html",
              body: `<meta charset="utf-8"><main><input placeholder="Buscar santo"><button>Buscar</button>
                <section><article><h3>Santo de control</h3><a href="${url}/1/editar">Editar</a></article></section>
                <script>
                  const results = document.querySelector("section");
                  document.querySelector("button").addEventListener("click", () => {
                    results.setAttribute("aria-busy", "true");
                    results.replaceChildren();
                    setTimeout(() => {
                      results.innerHTML = '<article><h3>Nuestra Se\u00f1ora de Guadalupe</h3><a href="${url}/2/editar">Editar</a></article>';
                      results.removeAttribute("aria-busy");
                    }, 700);
                  });
                </script></main>`,
            }));
            await page.goto(url);
            const rows = await search(page, "santos", page.getByRole("textbox"), page.getByRole("button"), "Guadalupe");
            console.log(JSON.stringify({ rows, sameUrl: page.url() === url }));
          } finally {
            await browser.close();
          }
        '''
        result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT,
                                text=True, capture_output=True, timeout=45)
        self.assertEqual(result.returncode, 0, result.stderr)
        payload = json.loads(result.stdout)
        self.assertTrue(payload["sameUrl"])
        self.assertEqual([row["name"] for row in payload["rows"]], ["Nuestra Señora de Guadalupe"])

    def test_scope_of_http_failures_in_catalogue_read(self) -> None:
        script = '''
          import { chromium } from "playwright";
          import { readCatalogues } from "./scripts/panel_index_playwright.mjs";
          const browser = await chromium.launch();
          const origin = "https://panel.example.test";
          const base = origin + "/espiritualidad/";
          const urls = { evangelios: base + "evangelios", santos: base + "santos" };
          let failGospelPage = false;
          try {
            const context = await browser.newContext({ serviceWorkers: "block", offline: true });
            await context.route("**/*", route => {
              const url = new URL(route.request().url());
              if (url.origin !== origin || route.request().method() !== "GET") return route.abort();
              if (url.href === urls.santos || url.searchParams.has("page")) {
                return route.fulfill({ status: 503, body: "PRIVATE ERROR BODY" });
              }
              const next = failGospelPage ? '<a rel="next" href="?page=2">Siguiente</a>' : '';
              const body = `<main><p>Total: ${failGospelPage ? 2 : 1}</p>
                <article><h3>Lectura</h3><p>Mateo 21, 23-27.29a</p>
                <a href="${urls.evangelios}/42/editar">Editar</a></article>${next}</main>`;
              return route.fulfill({ contentType: "text/html", body });
            });
            const page = await context.newPage();
            const initial = await readCatalogues(page, urls, 10);
            failGospelPage = true;
            const pagination = await readCatalogues(page, urls, 10);
            console.log(JSON.stringify({initial, pagination}));
          } finally {
            await browser.close();
          }
        '''
        result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT,
                                text=True, capture_output=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn("PRIVATE ERROR BODY", result.stdout)
        payload = json.loads(result.stdout)
        self.assertEqual(payload["initial"]["summary"]["errors"], ["santos:http_503"])
        self.assertTrue(payload["initial"]["coverage"]["evangelios"]["complete"])
        self.assertEqual(payload["initial"]["coverage"]["santos"]["reason"], "http_503")
        partial = payload["pagination"]
        self.assertEqual(partial["summary"]["errors"], ["evangelios:http_503", "santos:http_503"])
        self.assertEqual([row["admin_id"] for row in partial["evangelios"]], [42])
        self.assertEqual(partial["coverage"]["evangelios"], {"complete": False, "expected_total": 2, "reason": "http_503"})


if __name__ == "__main__":
    unittest.main()
