import os
import ssl
import signal
import subprocess
import re
import time
import certifi
import feedparser
import logging
from logging.handlers import TimedRotatingFileHandler
from datetime import datetime
from urllib.parse import parse_qs, quote, quote_plus, urlparse, urljoin, urlsplit, urlunsplit
from zoneinfo import ZoneInfo
import sys
import unicodedata
from selenium import webdriver
from selenium.common.exceptions import NoSuchElementException, StaleElementReferenceException, TimeoutException, WebDriverException
from selenium.webdriver.chrome.service import Service as ChromeService
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from urllib3.exceptions import ConnectTimeoutError, MaxRetryError, ProtocolError, ReadTimeoutError

# 1. Cargar credenciales y URLs desde variables de entorno
USERNAME = os.getenv("DIOCESIS_USERNAME")
PASSWORD = os.getenv("DIOCESIS_PASSWORD")
LOGIN_URL = "https://admin.diocesisdeneiva.org/auth/login?callbackUrl=%2Fdashboard"
DIOS_HOY_URL = "https://admin.diocesisdeneiva.org/espiritualidad/dios-hoy"
YOUTUBE_FEED = "https://www.youtube.com/feeds/videos.xml?channel_id=UCydLv78Ybqcg2y74FR2VYIw"
DEFAULT_TIMEOUT = int(os.getenv("DIOCESIS_TIMEOUT", "15"))
PAGE_LOAD_TIMEOUT = int(os.getenv("DIOCESIS_PAGE_LOAD_TIMEOUT", "90"))
PAGE_LOAD_STRATEGY = os.getenv("DIOCESIS_PAGE_LOAD_STRATEGY", "eager").strip().lower()
GET_RETRIES = int(os.getenv("DIOCESIS_GET_RETRIES", "2"))
GET_RETRY_WAIT = float(os.getenv("DIOCESIS_GET_RETRY_WAIT", "3"))
LOGIN_TIMEOUT = int(os.getenv("DIOCESIS_LOGIN_TIMEOUT", "45"))
LOGIN_COMMAND_TIMEOUT = 20
LOGIN_PAGE_LOAD_TIMEOUT = 30
LOGIN_TRANSPORT_MARGIN = 5
LOGIN_MAX_ATTEMPTS = 3
CHROME_STOP_TIMEOUT = 3
PANEL_TZ = ZoneInfo("America/Bogota")
VIDEO_MONTHS = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()
EVANGELIO_TIMEOUT = int(os.getenv("DIOCESIS_EVANGELIO_TIMEOUT", "45"))
EVANGELIO_RETRIES = int(os.getenv("DIOCESIS_EVANGELIO_RETRIES", "1"))
EVANGELIO_DIRECT_URL = os.getenv(
    "DIOCESIS_EVANGELIO_URL",
    "https://admin.diocesisdeneiva.org/espiritualidad/evangelios",
)
VIDEO_URL_SELECTOR = os.getenv(
    "DIOCESIS_VIDEO_URL_SELECTOR",
    "input[type='url'], input[placeholder*='Embed']",
)
VIDEO_BUTTON_INDEX = os.getenv("DIOCESIS_VIDEO_BUTTON_INDEX")
VIDEO_WIDTH = int(os.getenv("DIOCESIS_VIDEO_WIDTH", "840"))
VIDEO_HEIGHT = int(os.getenv("DIOCESIS_VIDEO_HEIGHT", "472"))
LOG_DIR = os.getenv("DIOCESIS_LOG_DIR", "/Users/gabops/Downloads/Diocesis/logs")
LOG_LEVEL = os.getenv("DIOCESIS_LOG_LEVEL", "INFO").upper()
TRANSPORT_ERRORS = (ConnectTimeoutError, MaxRetryError, ProtocolError, ReadTimeoutError, TimeoutError)
NAVIGATION_RETRY_EXCEPTIONS = (TimeoutException, WebDriverException, *TRANSPORT_ERRORS)
VALID_PAGE_LOAD_STRATEGIES = {"normal", "eager", "none"}
SENSITIVE_QUERY_KEYS = {"email", "password", "userEmail", "userPassword"}

def get_latest_video_url(day=None):
    """Devuelve el video mas reciente de la serie para la fecha solicitada."""
    day = day or datetime.now(PANEL_TZ).date()
    ssl._create_default_https_context = lambda: ssl.create_default_context(cafile=certifi.where())
    feed = feedparser.parse(YOUTUBE_FEED)
    if feed.bozo:
        raise RuntimeError(f"Error al leer el feed de YouTube: {feed.bozo_exception}")
    if not feed.entries:
        raise RuntimeError("El feed de YouTube no tiene entradas.")

    def _norm(text: str) -> str:
        """Normalize titles to make matching robust across emojis/accents/styled unicode."""
        if not text:
            return ""
        # NFKC helps with compatibility chars (e.g. mathematical bold letters).
        text = unicodedata.normalize("NFKC", text)
        # Strip accents.
        text = unicodedata.normalize("NFKD", text)
        text = "".join(ch for ch in text if not unicodedata.combining(ch))
        # Lowercase in a unicode-aware way.
        text = text.casefold()
        # Drop punctuation/emojis/symbols; keep alnum and spaces.
        text = re.sub(r"[^a-z0-9]+", " ", text)
        text = re.sub(r"\s+", " ", text).strip()
        return text

    def _parse_csv_tokens(raw: str):
        if not raw:
            return []
        parts = [p.strip() for p in raw.split(",")]
        # Normalize tokens as well so callers can include accents/punctuation.
        return [_norm(p) for p in parts if _norm(p)]

    def _entry_ts(entry):
        # Prefer published time; fallback to updated.
        for attr in ("published_parsed", "updated_parsed"):
            value = getattr(entry, attr, None)
            if value:
                try:
                    return time.mktime(value)
                except (TypeError, OverflowError, OSError, ValueError):
                    pass
        return None

    title_pattern = os.getenv("DIOCESIS_VIDEO_TITLE_REGEX", r"gotitas\s+de\s+esperanza")
    try:
        title_re = re.compile(title_pattern, re.IGNORECASE)
    except re.error as exc:
        raise RuntimeError("DIOCESIS_VIDEO_TITLE_REGEX invalido.") from exc

    # Optional stable matching knobs:
    # - DIOCESIS_VIDEO_TITLE_REQUIRE: CSV tokens that must all be present.
    # - DIOCESIS_VIDEO_TITLE_FORBID: CSV tokens that must NOT be present.
    required_tokens = _parse_csv_tokens(os.getenv("DIOCESIS_VIDEO_TITLE_REQUIRE", ""))
    forbidden_tokens = _parse_csv_tokens(os.getenv("DIOCESIS_VIDEO_TITLE_FORBID", ""))
    month = VIDEO_MONTHS[day.month - 1]
    date_in_title = re.compile(rf"\b0?{day.day}\s+de\s+{month}(?:\s+(?:de\s+)?(\d{{4}}))?\b")

    logger = logging.getLogger("diocesis")
    chosen = None
    # Sort by published/updated time to avoid relying on feed order.
    indexed = []
    for idx, entry in enumerate(feed.entries):
        ts = _entry_ts(entry)
        indexed.append((ts if ts is not None else -1, -idx, entry))
    indexed.sort(reverse=True)
    sorted_entries = [entry for _, __, entry in indexed]

    for entry in sorted_entries:
        title = getattr(entry, "title", "") or ""
        normalized = _norm(title)
        date_match = date_in_title.search(normalized)
        if not date_match or (date_match[1] and int(date_match[1]) != day.year):
            continue
        if required_tokens and not all(tok in normalized for tok in required_tokens):
            continue
        if forbidden_tokens and any(tok in normalized for tok in forbidden_tokens):
            continue
        if title_re.search(normalized):
            chosen = entry
            logger.info(
                "video_seleccionado titulo=%s require=%s forbid=%s regex=%s",
                title,
                required_tokens,
                forbidden_tokens,
                title_pattern,
            )
            break
    if chosen is None:
        raise RuntimeError(f"video_del_dia_no_disponible fecha={day.isoformat()}")

    if not getattr(chosen, "link", None):
        raise RuntimeError("La entrada mas reciente no tiene enlace.")
    return chosen.link  # esto devuelve https://www.youtube.com/watch?v=VIDEO_ID

def extract_video_id(url):
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    if host.endswith("youtu.be"):
        return parsed.path.lstrip("/")
    if "youtube.com" in host:
        params = parse_qs(parsed.query)
        if "v" in params:
            return params["v"][0]
    return None

def require_env():
    missing = []
    if not USERNAME:
        missing.append("DIOCESIS_USERNAME")
    if not PASSWORD:
        missing.append("DIOCESIS_PASSWORD")
    if missing:
        raise RuntimeError(f"Faltan variables de entorno: {', '.join(missing)}")

def redact_sensitive_text(text):
    if text is None:
        return text
    redacted = str(text)
    for secret in (USERNAME, PASSWORD):
        if not secret:
            continue
        variants = {
            secret,
            quote(secret, safe=""),
            quote_plus(secret),
        }
        for variant in variants:
            if variant:
                redacted = redacted.replace(variant, "***")
    for key in SENSITIVE_QUERY_KEYS:
        redacted = re.sub(
            rf"([?&](?:amp;)?{re.escape(key)}=)[^&\s]+",
            rf"\1***",
            redacted,
            flags=re.IGNORECASE,
        )
    return redacted

def safe_log_url(url):
    try:
        parts = urlsplit(url)
        return urlunsplit((parts.scheme, parts.netloc, parts.path, "", ""))
    except Exception:
        return redact_sensitive_text(url)

def url_has_sensitive_query(url):
    try:
        query = parse_qs(urlsplit(url).query)
    except Exception:
        return False
    query_keys = {key.lower() for key in query}
    return any(key.lower() in query_keys for key in SENSITIVE_QUERY_KEYS)

def setup_logger():
    os.makedirs(LOG_DIR, exist_ok=True)
    logger = logging.getLogger("diocesis")
    logger.setLevel(getattr(logging, LOG_LEVEL, logging.INFO))
    if not logger.handlers:
        log_path = os.path.join(LOG_DIR, "diocesis.log")
        handler = TimedRotatingFileHandler(
            log_path,
            when="midnight",
            interval=1,
            backupCount=30,
            encoding="utf-8",
        )
        formatter = logging.Formatter(
            "%(asctime)s %(levelname)s [%(name)s] %(message)s"
        )
        handler.setFormatter(formatter)
        secrets = [USERNAME, PASSWORD]
        handler.addFilter(RedactFilter(secrets))
        logger.addHandler(handler)

    # In GitHub Actions it's much faster to debug if the same log lines also go to stdout.
    if os.getenv("DIOCESIS_STDOUT_LOG") == "1" or os.getenv("GITHUB_ACTIONS") == "true":
        has_stream = any(isinstance(h, logging.StreamHandler) for h in logger.handlers)
        if not has_stream:
            stream = logging.StreamHandler(stream=sys.stdout)
            stream.setFormatter(
                logging.Formatter("%(asctime)s %(levelname)s [%(name)s] %(message)s")
            )
            stream.addFilter(RedactFilter([USERNAME, PASSWORD]))
            logger.addHandler(stream)
    return logger

class RedactFilter(logging.Filter):
    def __init__(self, secrets):
        super().__init__()
        self.secrets = [secret for secret in secrets if secret]

    def filter(self, record):
        message = redact_sensitive_text(record.getMessage())
        record.msg = message
        record.args = ()
        return True

def log_phase(logger, message):
    logger.info("fase=%s", message)

def _redact_debug_html(html):
    if not html:
        return html
    html = redact_sensitive_text(html)
    # Avoid leaking session/JWT tokens or similar secrets in uploaded artifacts.
    html = re.sub(r'"token"\s*:\s*"[^"]+"', '"token":"***"', html)
    html = re.sub(r'eyJ[a-zA-Z0-9_\-]+\.[a-zA-Z0-9_\-]+\.[a-zA-Z0-9_\-]+', '***', html)
    # Basic PII redaction (best-effort).
    html = re.sub(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '***@***', html)
    html = re.sub(r'\b\d{7,}\b', '***', html)
    return html

def dump_debug_artifacts(driver, logger, label):
    timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    safe_label = "".join(c if c.isalnum() or c in ("-", "_") else "_" for c in label)
    base = os.path.join(LOG_DIR, f"debug-{safe_label}-{timestamp}")
    try:
        driver.save_screenshot(f"{base}.png")
    except WebDriverException as exc:
        logger.warning("no_se_pudo_guardar_screenshot error=%s", exc)
    try:
        with open(f"{base}.html", "w", encoding="utf-8") as handle:
            handle.write(_redact_debug_html(driver.page_source or ""))
    except OSError as exc:
        logger.warning("no_se_pudo_guardar_html error=%s", exc)

def _navigation_reached_target(driver, target_url):
    try:
        current_url = driver.current_url
    except WebDriverException:
        return False, ""
    if not current_url or current_url.startswith("about:"):
        return False, current_url
    try:
        current = urlsplit(current_url)
        target = urlsplit(target_url)
    except ValueError:
        return False, current_url
    current_path = current.path.rstrip("/") or "/"
    target_path = target.path.rstrip("/") or "/"
    return (
        current.scheme in {"http", "https"}
        and current.netloc == target.netloc
        and current_path == target_path
    ), current_url

def safe_get(driver, url, logger, label=None):
    max_attempts = max(1, GET_RETRIES + 1)
    for attempt in range(1, max_attempts + 1):
        try:
            logger.info("navegar url=%s intento=%s", label or url, attempt)
            driver.get(url)
            return
        except NAVIGATION_RETRY_EXCEPTIONS as exc:
            logger.warning(
                "navegacion_fallo url=%s intento=%s/%s error=%s",
                label or url,
                attempt,
                max_attempts,
                type(exc).__name__,
            )
            try:
                driver.execute_script("window.stop();")
            except Exception:
                pass
            reached, current_url = _navigation_reached_target(driver, url)
            if reached:
                logger.warning(
                    "navegacion_timeout_continuando url=%s intento=%s/%s current_url=%s",
                    label or url,
                    attempt,
                    max_attempts,
                    current_url,
                )
                return
            if attempt >= max_attempts:
                raise
            time.sleep(GET_RETRY_WAIT)

def safe_click(driver, element):
    driver.execute_script("arguments[0].scrollIntoView({block: 'center'});", element)
    try:
        element.click()
    except WebDriverException:
        driver.execute_script("arguments[0].click();", element)

def do_login(driver, logger):
    target = urlsplit(LOGIN_URL)

    def login_form(d):
        current = urlsplit(d.current_url)
        if (current.scheme, current.netloc, current.path) != (target.scheme, target.netloc, target.path):
            return False
        if d.execute_script("return document.readyState") != "complete":
            return False
        fields = [EC.element_to_be_clickable(locator)(d) for locator in (
            (By.ID, "email"), (By.ID, "password"), (By.CSS_SELECTOR, "button[type='submit']"),
        )]
        return fields if all(fields) else False

    def authenticated(d):
        url = d.current_url
        if url_has_sensitive_query(url):
            raise RuntimeError("login_envio_inseguro_detectado; revisar el formulario y rotar credenciales")
        current = urlsplit(url)
        return (current.scheme, current.netloc) == (target.scheme, target.netloc) and (
            current.path == "/dashboard" or current.path.startswith("/dashboard/") or (
                current.path != target.path and bool(d.find_elements(By.CSS_SELECTOR, "a[href*='/espiritualidad']"))
            )
        )

    page_load_timeout = min(PAGE_LOAD_TIMEOUT, LOGIN_PAGE_LOAD_TIMEOUT)
    driver.set_page_load_timeout(page_load_timeout)
    config = driver.command_executor.client_config
    command_timeout = config.timeout
    logger.info("login_paso=navegar timeout_segundos=%s", page_load_timeout)
    # Let ChromeDriver report a page timeout before the local HTTP request expires.
    config.timeout = max(command_timeout, page_load_timeout + LOGIN_TRANSPORT_MARGIN)
    try:
        driver.get(LOGIN_URL)
    finally:
        config.timeout = command_timeout
    driver.set_page_load_timeout(min(PAGE_LOAD_TIMEOUT, command_timeout - LOGIN_TRANSPORT_MARGIN))

    logger.info("login_paso=esperar_formulario")
    login_wait = WebDriverWait(driver, LOGIN_TIMEOUT)
    email, password, submit = login_wait.until(login_form)
    logger.info("login_paso=enviar_formulario")
    email.clear()
    email.send_keys(USERNAME)
    password.clear()
    password.send_keys(PASSWORD)
    # Avoid a second click in the same session if the submit timed out.
    submit.click()
    logger.info("login_paso=confirmar_sesion")
    login_wait.until(authenticated)

def close_driver(driver, logger):
    try:
        driver.quit()
    except NAVIGATION_RETRY_EXCEPTIONS as exc:
        logger.warning("chrome_cierre_fallo tipo=%s", type(exc).__name__)

class BoundedChromeService(ChromeService):
    def __init__(self):
        super().__init__(popen_kw={"start_new_session": True} if os.name == "posix" else {})

    def stop(self):
        # Selenium has already tried to quit the session. Do not query a stuck driver again.
        process = getattr(self, "process", None)
        if process is None:
            return
        try:
            if process.poll() is not None:
                return
            if os.name == "posix":
                os.killpg(process.pid, signal.SIGTERM)
            else:
                process.terminate()
            try:
                process.wait(CHROME_STOP_TIMEOUT)
            except subprocess.TimeoutExpired:
                if os.name == "posix":
                    os.killpg(process.pid, signal.SIGKILL)
                else:
                    process.kill()
                process.wait(CHROME_STOP_TIMEOUT)
        except ProcessLookupError:
            process.poll()
        finally:
            if process.stdin is not None:
                process.stdin.close()


def open_authenticated_browser(options, logger):
    failures = []
    for attempt in range(1, LOGIN_MAX_ATTEMPTS + 1):
        driver = None
        authenticated = False
        try:
            logger.info("login_intento=%s/%s", attempt, LOGIN_MAX_ATTEMPTS)
            driver = webdriver.Chrome(options=options, service=BoundedChromeService(), keep_alive=False)
            config = driver.command_executor.client_config
            old_timeout = config.timeout
            config.timeout = LOGIN_COMMAND_TIMEOUT
            # The non-persistent executor reads these settings for every command.
            # Retry the browser session, not a potentially non-idempotent HTTP command.
            config.init_args_for_pool_manager = {"init_args_for_pool_manager": {"retries": False}}
            do_login(driver, logger)
            driver.set_page_load_timeout(PAGE_LOAD_TIMEOUT)
            config.timeout = old_timeout
            authenticated = True
            logger.info("login_ok intento=%s/%s", attempt, LOGIN_MAX_ATTEMPTS)
            return driver
        except NAVIGATION_RETRY_EXCEPTIONS as exc:
            error_type = type(exc).__name__
            failures.append(error_type)
            reason = exc.reason if isinstance(exc, MaxRetryError) else exc
            logger.warning(
                "login_fallo intento=%s/%s tipo=%s causa=%s",
                attempt, LOGIN_MAX_ATTEMPTS, error_type, type(reason).__name__,
            )
            if attempt == LOGIN_MAX_ATTEMPTS:
                raise RuntimeError(
                    f"login_no_confirmado intentos_realizados={attempt} tipos={','.join(failures)}"
                ) from None
        finally:
            if driver is not None and not authenticated:
                try:
                    close_driver(driver, logger)
                except (OSError, subprocess.TimeoutExpired) as exc:
                    logger.warning("chrome_servicio_cierre_fallo tipo=%s", type(exc).__name__)

def find_day_button(driver, wait, day):
    buttons = wait.until(
        EC.presence_of_all_elements_located((By.XPATH, f"//button[normalize-space()='{day}']"))
    )
    for button in buttons:
        if button.is_displayed() and button.is_enabled():
            return button
    raise RuntimeError(f"No se encontro el boton del dia {day}.")

def infer_evangelio_url(driver):
    """
    Infer the day-specific 'Evangelio y santo' URL from visible anchors in Dios Hoy.

    Important: do NOT regex page_source; Next.js pages often embed notFound/error payloads and
    route strings in scripts that are not actually navigable. We only trust real <a href=...>.
    """
    anchors = driver.find_elements(By.CSS_SELECTOR, "a[href*='evangelios-y-santo']")
    candidates = []
    for a in anchors:
        try:
            if not a.is_displayed():
                continue
            if a.find_elements(By.XPATH, "ancestor::aside"):
                continue
            href = (a.get_attribute("href") or "").strip()
            if not href:
                continue
            candidates.append(href)
        except WebDriverException:
            continue
    for href in candidates:
        if "dios-hoy" in href:
            return href
    return candidates[0] if candidates else None

def _strip_url(url):
    return safe_log_url(url)

def _is_not_found_page(driver):
    # Avoid false-positives from Next.js serialized payloads in <script>.
    try:
        title = (driver.title or "").strip()
        if title.startswith("404"):
            return True
    except WebDriverException:
        pass
    try:
        text = driver.execute_script("return (document.body && document.body.innerText) || ''") or ""
        text = text.strip()
        if "This page could not be found" in text:
            return True
        if text.startswith("404") and "could not be found" in text:
            return True
    except WebDriverException:
        pass
    return False

def _wait_for_evangelio_dios_hoy_page(driver, timeout):
    local_wait = WebDriverWait(driver, timeout)
    return local_wait.until(
        EC.any_of(
            EC.presence_of_element_located((By.XPATH, "//*[normalize-space()='Evangelios actuales']")),
            EC.presence_of_element_located((By.XPATH, "//*[normalize-space()='Evangelios disponibles']")),
        )
    )

def wait_for_day_content_hint(driver, timeout=8):
    try:
        WebDriverWait(driver, timeout).until(
            EC.any_of(
                EC.presence_of_element_located((By.CSS_SELECTOR, "main a[href*='evangelios-y-santo']")),
                EC.presence_of_element_located((By.XPATH, "//*[not(ancestor::aside)]//*[contains(translate(normalize-space(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'),'evangelio') and contains(translate(normalize-space(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'),'santo')]")),
                EC.presence_of_element_located((By.CSS_SELECTOR, "div[contenteditable='true']")),
            )
        )
    except TimeoutException:
        pass

def _log_candidate_evangelio_links(driver, logger, limit=25):
    try:
        links = driver.find_elements(By.CSS_SELECTOR, "a[href]")
    except WebDriverException:
        return
    out = []
    for a in links:
        try:
            if not a.is_displayed():
                continue
            if a.find_elements(By.XPATH, "ancestor::aside"):
                continue
            href = (a.get_attribute("href") or "").strip()
            txt = (a.text or "").strip()
            if not href:
                continue
            hay = f"{txt} {href}".lower()
            if "dios-hoy" not in hay and "evangel" not in hay and "santo" not in hay:
                continue
            out.append((txt[:80], _strip_url(href)))
        except WebDriverException:
            continue
        if len(out) >= limit:
            break
    if out:
        logger.info("links_candidatos_evangelio count=%s sample=%s", len(out), out[:10])

def open_evangelio_santo(driver, wait, logger, day):
    """
    Open the day-specific 'Evangelio y santo' section from within Dios Hoy.

    Avoids the common false positive: landing on /espiritualidad/evangelios (global list).
    """
    start_url_stripped = _strip_url(driver.current_url)

    def _reset_context(tag):
        logger.info("reset_contexto_dios_hoy intento=%s", tag)
        safe_get(driver, DIOS_HOY_URL, logger, f"dios_hoy_reset_{tag}")
        day_button = find_day_button(driver, wait, day)
        safe_click(driver, day_button)
        wait_for_day_content_hint(driver)

    inferred = infer_evangelio_url(driver)
    if inferred:
        target = inferred
        if target.startswith("/"):
            target = urljoin(DIOS_HOY_URL, target)

        targets = [target]
        # Heuristic fallbacks: some installations expose different subroutes.
        if "/evangelios-y-santo/evangelium" in target:
            base = target.replace("/evangelios-y-santo/evangelium", "/evangelios-y-santo")
            targets = [
                base,
                base + "/evangelios",
                base + "/evangelio",
                target,
            ]

        opened = False
        for t in targets:
            logger.info("evangelio_url_inferida url=%s", _strip_url(t))
            safe_get(driver, t, logger, "evangelio_santo_inferida")
            if _is_not_found_page(driver):
                logger.warning("evangelio_url_inferida_404 url=%s", _strip_url(driver.current_url))
                continue
            try:
                _wait_for_evangelio_dios_hoy_page(driver, EVANGELIO_TIMEOUT)
                opened = True
                break
            except TimeoutException:
                logger.warning("no_se_confirmo_evangelio intento=inferida url=%s", _strip_url(driver.current_url))
                continue

        if not opened:
            _reset_context("inferida_fallida")

        else:
            cur = _strip_url(driver.current_url)
            if "/espiritualidad/evangelios" in cur and "dios-hoy" not in cur:
                logger.warning(
                    "pagina_incorrecta_evangelios_listado intento=inferida url=%s start_url=%s",
                    cur,
                    start_url_stripped,
                )
                _reset_context("inferida_wrong_page")
            else:
                return

    candidates = [
        (By.CSS_SELECTOR, "main a[href*='evangelios-y-santo']"),
        (By.XPATH, "//main//a[contains(@href,'dios-hoy') and contains(@href,'evangelios-y-santo') and not(ancestor::aside)]"),
        (By.XPATH, "//main//a[contains(@href,'dios-hoy') and (contains(@href,'evangel') or contains(@href,'santo')) and not(ancestor::aside)]"),
        (By.XPATH, "//*[not(ancestor::aside)]//*[self::a or self::button or self::span][contains(translate(normalize-space(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'),'evangelio') and contains(translate(normalize-space(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'),'santo')]"),
    ]

    last = None
    for idx, (by, sel) in enumerate(candidates, start=1):
        try:
            el = WebDriverWait(driver, 20).until(EC.element_to_be_clickable((by, sel)))
            safe_click(driver, el)

            cur = _strip_url(driver.current_url)
            if "/espiritualidad/evangelios" in cur and "dios-hoy" not in cur:
                logger.warning(
                    "pagina_incorrecta_evangelios_listado intento=%s url=%s start_url=%s",
                    idx,
                    cur,
                    start_url_stripped,
                )
                _reset_context(f"wrong_page_{idx}")
                continue
            if _is_not_found_page(driver):
                logger.warning(
                    "pagina_404_evangelio intento=%s url=%s start_url=%s",
                    idx,
                    _strip_url(driver.current_url),
                    start_url_stripped,
                )
                _reset_context(f"404_{idx}")
                continue

            _wait_for_evangelio_dios_hoy_page(driver, EVANGELIO_TIMEOUT)
            return
        except TimeoutException as exc:
            last = exc
            logger.warning("no_se_confirmo_evangelio intento=%s url=%s", idx, _strip_url(driver.current_url))
            _log_candidate_evangelio_links(driver, logger)
            _reset_context(f"timeout_{idx}")

    dump_debug_artifacts(driver, logger, "open_evangelio_santo")
    raise last if last else TimeoutException("No se pudo abrir Evangelio y santo.")


def find_evangelio_link(driver):
    wait = WebDriverWait(driver, EVANGELIO_TIMEOUT)
    selectors = [
        (By.CSS_SELECTOR, "a[href*='/espiritualidad/evangelios']"),
        (By.XPATH, "//a[contains(@href,'/espiritualidad/evangelios')]"),
        (By.XPATH, "//*[self::a or self::button][normalize-space()='Evangelios']"),
        (By.XPATH, "//*[normalize-space()='Evangelios']/ancestor::a[1]"),
    ]
    last_error = None
    for by, selector in selectors:
        try:
            return wait.until(EC.presence_of_element_located((by, selector)))
        except TimeoutException as exc:
            last_error = exc
    raise last_error if last_error else TimeoutException("No se encontro el enlace de evangelio.")

def detect_evangelio_page(driver):
    wait = WebDriverWait(driver, EVANGELIO_TIMEOUT)
    def _check(_):
        if find_visible_by_xpath(driver, "//*[normalize-space()='Evangelios actuales']"):
            return 'dios_hoy'
        if find_visible_by_xpath(driver, "//*[normalize-space()='Evangelios disponibles']"):
            return 'dios_hoy'
        if find_visible_by_xpath(driver, "//*[contains(normalize-space(),'Agregar evangelio')]"):
            return 'list'
        links = driver.find_elements(By.CSS_SELECTOR, "a[href*='/espiritualidad/evangelios/'][href$='/editar']")
        for link in links:
            if link.is_displayed():
                return 'list'
        if find_visible_by_xpath(driver, "//h1[contains(translate(normalize-space(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'),'evangelios')]"):
            return 'list'
        return False
    return wait.until(_check)

def find_first_evangelio_edit_link(driver):
    links = driver.find_elements(By.CSS_SELECTOR, "a[href*='/espiritualidad/evangelios/'][href$='/editar']")
    for link in links:
        if link.is_displayed() and link.is_enabled():
            return link
    raise RuntimeError('No se encontro un enlace Editar en la lista de evangelios.')

def log_evangelio_card_info(logger, link):
    try:
        card = link.find_element(By.XPATH, 'ancestor::li[1]')
    except NoSuchElementException:
        card = None
    title = None
    reference = None
    if card:
        try:
            title = card.find_element(By.CSS_SELECTOR, 'h1, h2, h3, h4').text
        except NoSuchElementException:
            pass
        try:
            reference = card.find_element(By.CSS_SELECTOR, 'span.text-ecclesiaBlue').text
        except NoSuchElementException:
            pass
    if title or reference:
        logger.info('evangelio_seleccionado titulo=%s referencia=%s', title, reference)

def find_editor_root(editor):
    try:
        return editor.find_element(
            By.XPATH, "ancestor::*[.//button[@type='button'] or .//span[@role='button']][1]"
        )
    except NoSuchElementException:
        return editor

def find_visible_by_css(driver, selector):
    for element in driver.find_elements(By.CSS_SELECTOR, selector):
        if element.is_displayed():
            return element
    return None

def find_visible_by_xpath(driver, xpath):
    for element in driver.find_elements(By.XPATH, xpath):
        if element.is_displayed():
            return element
    return None

def open_video_dialog(driver, wait, editor):
    url_input = find_visible_by_css(driver, VIDEO_URL_SELECTOR)
    if url_input:
        return url_input

    root = find_editor_root(editor)
    video_button = find_visible_by_css(root, ".ql-video")
    if video_button:
        safe_click(driver, video_button)
        return wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, VIDEO_URL_SELECTOR)))
    buttons = root.find_elements(By.CSS_SELECTOR, "button[type='button'], span[role='button']")
    candidates = []
    for button in buttons:
        if not button.is_displayed() or not button.is_enabled():
            continue
        if button.text.strip():
            continue
        candidates.append(button)

    if VIDEO_BUTTON_INDEX is not None:
        try:
            index = int(VIDEO_BUTTON_INDEX)
        except ValueError as exc:
            raise RuntimeError("DIOCESIS_VIDEO_BUTTON_INDEX debe ser un entero.") from exc
        if index < 0 or index >= len(candidates):
            raise RuntimeError("DIOCESIS_VIDEO_BUTTON_INDEX esta fuera de rango.")
        safe_click(driver, candidates[index])
        return wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, VIDEO_URL_SELECTOR)))

    for button in candidates:
        safe_click(driver, button)
        try:
            return WebDriverWait(driver, 1).until(
                EC.visibility_of_element_located((By.CSS_SELECTOR, VIDEO_URL_SELECTOR))
            )
        except TimeoutException:
            try:
                if button.get_attribute("aria-pressed") == "true":
                    safe_click(driver, button)
            except WebDriverException:
                pass
            try:
                driver.find_element(By.TAG_NAME, "body").send_keys(Keys.ESCAPE)
            except WebDriverException:
                pass
            continue

    raise RuntimeError("No se pudo abrir el dialogo para insertar video.")

def find_modal_submit(url_input):
    containers = [
        "ancestor::*[@role='dialog'][1]",
        "ancestor::*[@aria-modal='true'][1]",
        "ancestor::*[contains(@class,'modal')][1]",
        "ancestor::form[1]",
    ]
    container = None
    for path in containers:
        try:
            container = url_input.find_element(By.XPATH, path)
            break
        except NoSuchElementException:
            continue
    if container is None:
        raise RuntimeError("No se encontro el contenedor del dialogo de video.")

    for button in container.find_elements(By.CSS_SELECTOR, "button"):
        if not button.is_displayed() or not button.is_enabled():
            continue
        if button.get_attribute("type") == "submit":
            return button
    for button in container.find_elements(By.CSS_SELECTOR, "button"):
        if not button.is_displayed() or not button.is_enabled():
            continue
        label = button.text.strip().lower()
        if label and label not in ("cancelar", "cerrar"):
            return button
    raise RuntimeError("No se encontro un boton para confirmar el video.")

def find_save_button(driver, editor):
    try:
        form = editor.find_element(By.XPATH, "ancestor::form[1]")
        buttons = form.find_elements(By.CSS_SELECTOR, "button")
        for button in buttons:
            if not button.is_displayed() or not button.is_enabled():
                continue
            label = button.text.strip().lower()
            if "guardar" in label or "actualizar" in label or "publicar" in label:
                return button
        for button in buttons:
            if button.get_attribute("type") == "submit":
                return button
    except NoSuchElementException:
        pass

    for label in ("Guardar", "Guardar cambios", "Actualizar", "Publicar"):
        matches = driver.find_elements(By.XPATH, f"//button[normalize-space()='{label}']")
        for button in matches:
            if button.is_displayed() and button.is_enabled():
                return button

    raise RuntimeError("No se encontro el boton de guardado.")

def build_embed_url(video_id, fallback_url):
    if video_id:
        return f"https://www.youtube.com/embed/{video_id}"
    return fallback_url

def place_cursor_after_title(driver, editor):
    script = """
    const editor = arguments[0];
    const marker = "Reflexión del día";
    const blocks = Array.from(editor.querySelectorAll("p, h1, h2, h3, h4, h5, h6, div"));
    let target = null;
    for (const block of blocks) {
      const text = (block.textContent || "").trim();
      if (text.includes(marker)) {
        target = block;
        break;
      }
    }
    if (!target) return false;
    const range = document.createRange();
    range.setStartAfter(target);
    range.collapse(true);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    editor.focus();
    return true;
    """
    return driver.execute_script(script, editor)

def place_cursor_end(driver, editor):
    script = """
    const editor = arguments[0];
    const range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    editor.focus();
    """
    driver.execute_script(script, editor)

def format_inserted_video(driver, editor, video_id, width, height):
    script = """
    const editor = arguments[0];
    const videoId = arguments[1];
    const width = arguments[2];
    const height = arguments[3];
    const iframes = Array.from(editor.querySelectorAll("iframe.ql-video"));
    const target = iframes.find((node) => {
      const src = node.getAttribute("src") || "";
        return new URL(src, location.href).pathname === "/embed/" + videoId;
    });
    if (!target) return false;
    target.setAttribute("width", String(width));
    target.setAttribute("height", String(height));
    target.style.width = `${width}px`;
    target.style.height = `${height}px`;
    target.style.maxWidth = "100%";
    target.style.border = "0";
    target.style.display = "block";
    target.style.margin = "0 auto";
    const block = target.closest("p, div");
    if (block) {
      block.classList.add("ql-align-center");
      block.style.textAlign = "center";
      block.style.width = "100%";
    }
    return true;
    """
    return driver.execute_script(script, editor, video_id, width, height)

def video_state(container, video_id):
    frames = container.find_elements(By.CSS_SELECTOR, "iframe")
    if not frames:
        return "ausente"
    if len(frames) == 1:
        src = urlsplit(frames[0].get_attribute("src") or "")
        if (src.scheme == "https" and src.netloc in {
                "youtube.com", "www.youtube.com", "www.youtube-nocookie.com"}
                and src.path == "/embed/" + video_id):
            return "confirmado"
    return "conflicto"


def public_state(driver, day, video_id):
    url = "https://diocesisdeneiva.org/pastoral/espiritualidad/evangelio-del-dia?date=" + day.isoformat()
    driver.get(url)
    def dated_content(browser):
        if browser.current_url != url:
            return False
        main = browser.find_element(By.CSS_SELECTOR, "main.content")
        month = VIDEO_MONTHS[day.month - 1][:3]
        if (re.search(rf",\s+0?{day.day}\s+{month}\w*\.?\s+{day.year}\b", main.text, re.I)
                and "Reflexión del Evangelio" in main.text):
            return main
        return False
    def check(browser):
        main = dated_content(browser)
        if not main:
            return False
        return video_state(main, video_id)

    wait = WebDriverWait(driver, 15, ignored_exceptions=(StaleElementReferenceException,))
    wait.until(dated_content)
    time.sleep(3)
    return wait.until(check)


def reflection(driver, wait, day, logger):
    log_phase(logger, "verificar_fecha")
    safe_get(driver, DIOS_HOY_URL, logger, "dios_hoy")
    wait.until(lambda d: d.execute_script("return document.readyState === 'complete'"))
    selector = "main section a[href$='/evangelios-y-santo/evangelium']"
    def selected(d):
        links = [a for a in d.find_elements(By.CSS_SELECTOR, selector) if a.is_displayed()]
        return links[0].get_attribute("href") if len(links) == 1 else False
    for attempt in range(2):
        safe_click(driver, find_day_button(driver, wait, day.day))
        try:
            url = WebDriverWait(driver, 6).until(selected)
            break
        except TimeoutException:
            if attempt:
                raise RuntimeError("No se encontró una asignación única en el calendario")
            safe_get(driver, DIOS_HOY_URL, logger, "calendario_reintento")
            time.sleep(2)
    if not re.fullmatch(re.escape(DIOS_HOY_URL) + r"/[a-f0-9-]{36}/evangelios-y-santo/evangelium", url):
        raise RuntimeError("Enlace de evangelio no confirmado")
    edit = url.split("/evangelios-y-santo/")[0] + "/editar"
    safe_get(driver, edit, logger, "fecha_del_registro")
    wait.until(lambda d: d.find_element(By.ID, "dailyItemDate").get_attribute("value") == day.isoformat())
    if driver.current_url != edit:
        raise RuntimeError("Registro de fecha no confirmado")
    safe_get(driver, url, logger, "evangelio_del_registro")
    selector = "//*[normalize-space()='Evangelios actuales' and not(*)]/../descendant::button"
    reference = re.compile(r"^(?:San\s+)?(?:Mateo|Marcos|Lucas|Juan|Mt|Mc|Lc|Jn)\s*,?\s*\d+\s*,", re.I)
    entries = wait.until(lambda d: [b for b in d.find_elements(By.XPATH, selector)
                                    if b.is_displayed() and reference.match(b.text.strip())])
    logger.info("citas_actuales=%s ruta_confirmada=%s", len(entries), driver.current_url == url)
    if len(entries) != 1 or not entries[0].text.strip() or driver.current_url != url:
        raise RuntimeError("Evangelio actual no inequívoco")
    identity = (url, entries[0].text.strip())
    safe_click(driver, entries[0])
    button = find_edit_reflection_button(wait)
    wait_for_edit_enabled(wait, button)
    safe_click(driver, button)
    editor = wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, "main form .ql-editor[contenteditable=true]")))
    wait.until(lambda _: editor.text.strip() or editor.find_elements(By.TAG_NAME, "iframe"))
    return identity, editor


def prepare_save(driver, save):
    # Override the panel's smooth scrolling before Chrome computes the click point.
    driver.execute_script(
        "arguments[0].scrollIntoView({behavior:'instant', block:'center', inline:'nearest'});",
        save,
    )
    def reachable(browser):
        return save.is_displayed() and save.is_enabled() and browser.execute_script("""
            const button = arguments[0], rect = button.getBoundingClientRect();
            const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
            return button.contains(document.elementFromPoint(x, y));
        """, save)

    WebDriverWait(driver, 5, poll_frequency=0.2).until(
        reachable, "Guardar fuera de vista, deshabilitado o cubierto; no se envio el formulario"
    )


def publish(driver, wait, day, video_id, logger, read_only):
    identity, editor = reflection(driver, wait, day, logger)
    state = video_state(editor, video_id)
    logger.info("fecha=%s video_panel=%s lectura=%s", day, state, read_only)
    if read_only:
        save = find_save_button(driver, editor)
        logger.info("guardar_en_formulario=%s", save.find_element(By.XPATH, "ancestor::form[1]") ==
                    editor.find_element(By.XPATH, "ancestor::form[1]"))
        logger.info("video_publico=%s", public_state(driver, day, video_id))
        return
    if state == "conflicto":
        raise RuntimeError("Hay otro video o varios; revisar sin sobrescribir")
    if state == "ausente":
        original = editor.text.strip()
        embed_url = build_embed_url(video_id, None)
        if not place_cursor_after_title(driver, editor):
            place_cursor_end(driver, editor)
        field = open_video_dialog(driver, wait, editor)
        field.clear()
        field.send_keys(embed_url)
        field.send_keys(Keys.ENTER)
        wait.until(lambda d: not find_visible_by_css(d, VIDEO_URL_SELECTOR))
        wait.until(lambda d: format_inserted_video(d, editor, video_id, VIDEO_WIDTH, VIDEO_HEIGHT))
        log_phase(logger, "preparar_guardado")
        save = find_save_button(driver, editor)
        prepare_save(driver, save)
        if (video_state(editor, video_id) != "confirmado" or editor.text.strip() != original
                or datetime.now(PANEL_TZ).date() != day):
            raise RuntimeError("Contenido o fecha no confirmados antes de guardar")
        if save.find_element(By.XPATH, "ancestor::form[1]") != editor.find_element(By.XPATH, "ancestor::form[1]"):
            raise RuntimeError("Guardar no pertenece al formulario")
        log_phase(logger, "guardar_una_vez")
        save.click()
        # Never resubmit on an uncertain response. Read the persisted editor anew.
        try:
            WebDriverWait(driver, 8).until(EC.staleness_of(editor))
        except TimeoutException:
            pass
        driver.get("about:blank")
        reopened, saved = reflection(driver, wait, day, logger)
        if (identity != reopened or video_state(saved, video_id) != "confirmado"
                or saved.text.strip() != original):
            raise RuntimeError("Guardado no confirmado al reabrir el día")
    logger.info("panel_verificado fecha=%s video=%s", day, video_id)
    for delay in (0, 10, 25, 45):
        time.sleep(delay)
        result = public_state(driver, day, video_id)
        logger.info("video_publico=%s fecha=%s", result, day)
        if result == "confirmado":
            return
    raise RuntimeError("Panel confirmado, publicación pública no confirmada; no volver a guardar")


def _looks_like_gospel_candidate(text):
    normalized = normalize_plain_text(text)
    if not normalized:
        return False
    excluded = (
        "editar",
        "eliminar",
        "agregar",
        "buscar",
        "evangelios actuales",
        "evangelios disponibles",
    )
    return not any(word in normalized for word in excluded)

def normalize_plain_text(text):
    normalized = unicodedata.normalize("NFKD", text or "")
    normalized = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    return normalized.casefold().strip()

def _find_current_gospel_button_now(driver):
    headers = driver.find_elements(By.XPATH, "//*[normalize-space()='Evangelios actuales']")
    for header in headers:
        if not header.is_displayed():
            continue
        scopes = []
        current = header
        for _ in range(5):
            try:
                current = current.find_element(By.XPATH, "..")
            except NoSuchElementException:
                break
            scopes.append(current)

        for scope in scopes:
            try:
                if "evangelios disponibles" in normalize_plain_text(scope.text):
                    continue
                controls = scope.find_elements(By.CSS_SELECTOR, "button, [role='button'], a")
            except WebDriverException:
                continue
            for control in controls:
                try:
                    text = control.text.strip()
                    if (
                        control.is_displayed()
                        and control.is_enabled()
                        and _looks_like_gospel_candidate(text)
                    ):
                        return control
                except WebDriverException:
                    continue
    return None

def find_current_gospel_button(driver, wait):
    wait.until(EC.presence_of_element_located((By.XPATH, "//*[normalize-space()='Evangelios actuales']")))
    local_wait = WebDriverWait(driver, EVANGELIO_TIMEOUT)
    return local_wait.until(lambda d: _find_current_gospel_button_now(d) or False)

def find_edit_reflection_button(wait):
    label = wait.until(EC.presence_of_element_located((By.XPATH, "//*[normalize-space()='Editar reflexión']")))
    try:
        return label.find_element(By.XPATH, "ancestor::button[1]")
    except NoSuchElementException:
        try:
            return label.find_element(By.XPATH, "ancestor::a[1]")
        except NoSuchElementException:
            return label

def wait_for_edit_enabled(wait, button):
    def is_enabled(_):
        classes = (button.get_attribute("class") or "").lower()
        disabled = button.get_attribute("disabled")
        return disabled is None and "text-gray-400" not in classes
    wait.until(is_enabled)

def main():
    require_env()
    logger = setup_logger()
    logger.info(
        "timezone=%s utc_offset_seconds=%s now_local=%s now_utc=%s",
        time.tzname,
        -time.timezone,
        datetime.now(),
        datetime.utcnow(),
    )
    logger.info("inicio_ejecucion")
    if PAGE_LOAD_STRATEGY not in VALID_PAGE_LOAD_STRATEGIES:
        raise RuntimeError(
            "DIOCESIS_PAGE_LOAD_STRATEGY debe ser normal, eager o none."
        )

    publication_date = datetime.now(PANEL_TZ).date()
    options = webdriver.ChromeOptions()
    options.add_argument("--headless=new")
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--disable-gpu")
    options.page_load_strategy = PAGE_LOAD_STRATEGY
    options.add_argument("--window-size=1400,900")
    logger.info(
        "browser_config page_load_strategy=%s page_load_timeout=%s get_retries=%s",
        PAGE_LOAD_STRATEGY,
        PAGE_LOAD_TIMEOUT,
        GET_RETRIES,
    )
    driver = None
    try:
        log_phase(logger, "obtener_video")
        video_url = get_latest_video_url(publication_date)
        video_id = extract_video_id(video_url)
        logger.info("video_url=%s", video_url)

        log_phase(logger, "login")
        driver = open_authenticated_browser(options, logger)
        wait = WebDriverWait(driver, DEFAULT_TIMEOUT)

        if not re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id or ""):
            raise RuntimeError("Identificador de video inválido")
        read_only = os.getenv("DIOCESIS_READ_ONLY", "false").lower() != "false"
        publish(driver, wait, publication_date, video_id, logger, read_only)
        logger.info("fin_diagnostico" if read_only else "fin_ejecucion publicacion_verificada")
    except Exception:
        logger.exception("fin_ejecucion error")
        raise
    finally:
        if driver is not None:
            close_driver(driver, logger)

if __name__ == "__main__":
    main()
