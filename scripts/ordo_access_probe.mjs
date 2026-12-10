import { chromium } from "playwright";

const url = "https://web-ordo-colombiano.cec.org.co/inicio";
const allow = (value, pattern) => pattern.test(value || "") ? value : null;
const channel = process.env.ALARMA_CHROME_CHANNEL === "chrome" ? "chrome" : undefined;
const time = new Date().toISOString();
const browser = await chromium.launch({ channel, timeout: 20_000 });
try {
  const page = await browser.newPage({ locale: "es-CO", timezoneId: "America/Bogota", viewport: { width: 1400, height: 900 } });
  const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
  if (!response) throw new Error("No HTTP response");
  const headers = response.headers();
  const destination = new URL(response.url());
  const redirects = [];
  for (let req = response.request().redirectedFrom(); req; req = req.redirectedFrom()) {
    const hop = await req.response();
    redirects.unshift({ host: new URL(req.url()).hostname, status: hop?.status() ?? null });
  }
  let signals = null;
  if (response.status() === 403) {
    const html = await response.text().catch(() => "");
    signals = {
      body_read: Boolean(html),
      cloudflare_brand: /cloudflare|cf-error-details/i.test(html),
      challenge_page: /<title>\s*Just a moment|cf-chl-/i.test(html),
      error_1020: /error(?:\s+code)?[:\s]+1020\b/i.test(html.replace(/<[^>]+>/g, " ")),
      generic_forbidden: /<title>\s*(?:403\s*)?Forbidden\s*<\/title>/i.test(html),
    };
  }
  console.log(JSON.stringify({
    utc: time, path: "/inicio", destination_host: destination.hostname,
    status: response.status(), redirects, server: allow(headers.server, /^[a-z0-9._ /-]{1,80}$/i),
    content_type: allow(headers["content-type"], /^[a-z0-9/; =._-]{1,80}$/i),
    cf_ray: allow(headers["cf-ray"], /^[a-f0-9]{12,32}(?:-[a-z]{3})?$/i),
    cf_mitigated: headers["cf-mitigated"] === "challenge" ? "challenge" : null,
    signals,
  }));
} finally {
  await browser.close();
}
