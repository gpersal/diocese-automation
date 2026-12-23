import importlib.util
import logging
import os
import subprocess
import unittest
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from selenium.common.exceptions import TimeoutException
from urllib3.exceptions import MaxRetryError, ReadTimeoutError


spec = importlib.util.spec_from_file_location("dios_hoy", Path(__file__).resolve().parents[1] / "import os.py")
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)


def video(title, url):
    return SimpleNamespace(title=title, link=url)


class PublicationTests(unittest.TestCase):
    day = date(2026, 12, 22)
    video_id = "NZbMEW2qicE"

    def editor(self, *urls):
        editor = Mock(text="Reflexión del día:")
        editor.find_elements.return_value = [Mock(get_attribute=Mock(return_value=url)) for url in urls]
        return editor

    def test_exact_unique_embed(self):
        url = app.build_embed_url(self.video_id, None)
        for urls, expected in [((), "ausente"), ((url,), "confirmado"), ((url, url), "conflicto"),
                               ((url + "x",), "conflicto"), ((url.replace("youtube", "notyoutube"),), "conflicto")]:
            self.assertEqual(app.video_state(self.editor(*urls), self.video_id), expected)

    def test_existing_video_never_saves_again_even_if_public_page_lags(self):
        editor = self.editor(app.build_embed_url(self.video_id, None))
        with patch.object(app, "reflection", return_value=("day", editor)), patch.object(
                app, "public_state", return_value="ausente") as public, patch.object(
                app, "find_save_button") as save, patch.object(app.time, "sleep"):
            with self.assertRaisesRegex(RuntimeError, "pública no confirmada"):
                app.publish(Mock(), Mock(), self.day, self.video_id, Mock(), False)
            self.assertEqual(public.call_count, 4)
            save.assert_not_called()

    def test_read_only_does_not_open_dialog(self):
        with patch.object(app, "reflection", return_value=("day", self.editor())), patch.object(
                app, "public_state", return_value="ausente"), patch.object(
                app, "find_save_button") as save, patch.object(app, "open_video_dialog") as dialog:
            app.publish(Mock(), Mock(), self.day, self.video_id, Mock(), True)
            dialog.assert_not_called()
            save.return_value.click.assert_not_called()

    def test_save_scrolls_instantly_and_waits_for_clear_center_without_clicking(self):
        driver, save = Mock(), Mock()
        driver.execute_script.side_effect = [None, False, True]
        app.prepare_save(driver, save)
        scroll, blocked, clear = driver.execute_script.call_args_list
        self.assertIn("behavior:'instant'", scroll.args[0])
        self.assertIn("block:'center'", scroll.args[0])
        self.assertIn("elementFromPoint", blocked.args[0])
        self.assertEqual(blocked, clear)
        save.click.assert_not_called()

    def test_blocked_save_does_not_submit(self):
        save = Mock()
        with patch.object(app, "reflection", return_value=("day", self.editor())), patch.object(
                app, "video_state", return_value="ausente"), patch.object(app, "open_video_dialog"), patch.object(
                app, "find_save_button", return_value=save), patch.object(app, "WebDriverWait") as wait:
            wait.return_value.until.side_effect = TimeoutException("cubierto")
            with self.assertRaisesRegex(TimeoutException, "cubierto"):
                app.publish(Mock(), Mock(), self.day, self.video_id, Mock(), False)
            save.click.assert_not_called()

    def test_failed_persistence_does_not_resubmit(self):
        editor, save = self.editor(), Mock()
        save.find_element.return_value = editor.find_element.return_value
        with patch.object(app, "reflection", return_value=("day", editor)), patch.object(
                app, "video_state", side_effect=["ausente", "confirmado", "ausente"]), patch.object(
                app, "datetime") as clock, patch.object(app, "open_video_dialog"), patch.object(
                app, "find_save_button", return_value=save), patch.object(app, "WebDriverWait"):
            clock.now.return_value.date.return_value = self.day
            with self.assertRaisesRegex(RuntimeError, "Guardado no confirmado"):
                app.publish(Mock(), Mock(), self.day, self.video_id, Mock(), False)
            save.click.assert_called_once()


class VideoSelectionTests(unittest.TestCase):
    def test_selects_edition_by_title_not_feed_order(self):
        expected = "https://www.youtube.com/watch?v=pKTuYhdAoJk"
        feed = SimpleNamespace(bozo=False, entries=[
            video("Gotitas de esperanza | 10 de diciembre 2026", "yesterday"),
            video("Otro video | 11 de diciembre 2026", "other-series"),
            video("Gotitas de esperanza | 11 de diciembre 2025", "prior-year"),
            video("\U0001d406\U0001d40e\U0001d413\U0001d408\U0001d413\U0001d400\U0001d412 de esperanza | 11 de diciembre 2026", expected),
        ])
        with patch.object(app.feedparser, "parse", return_value=feed), patch.dict(os.environ, {}, clear=True):
            self.assertEqual(app.get_latest_video_url(date(2026, 12, 11)), expected)

    def test_does_not_fall_back_to_yesterday(self):
        feed = SimpleNamespace(bozo=False, entries=[
            video("Gotitas de esperanza | 10 de diciembre 2026", "yesterday"),
        ])
        with patch.object(app.feedparser, "parse", return_value=feed), patch.dict(os.environ, {}, clear=True):
            with self.assertRaisesRegex(RuntimeError, "video_del_dia_no_disponible"):
                app.get_latest_video_url(date(2026, 12, 11))


class LoginTests(unittest.TestCase):
    def setUp(self):
        port = patch("selenium.webdriver.common.utils.free_port", return_value=9515)
        port.start()
        self.addCleanup(port.stop)

    def test_restarts_chrome_after_transport_timeout(self):
        logger = logging.getLogger("test_dios_hoy")
        sessions = [Mock(), Mock()]
        for session in sessions:
            session.command_executor.client_config.timeout = 120

        def login(driver, _logger):
            config = driver.command_executor.client_config
            self.assertEqual(config.timeout, 20)
            self.assertEqual(config.init_args_for_pool_manager, {"init_args_for_pool_manager": {"retries": False}})
            if driver is sessions[0]:
                raise ReadTimeoutError(None, None, "ChromeDriver unresponsive")

        with patch.object(app.webdriver, "Chrome", side_effect=sessions) as start, patch.object(app, "do_login", side_effect=login):
            self.assertIs(app.open_authenticated_browser(Mock(), logger), sessions[1])
        self.assertEqual(start.call_count, 2)
        for call in start.call_args_list:
            self.assertFalse(call.kwargs["keep_alive"])
            self.assertIsInstance(call.kwargs["service"], app.BoundedChromeService)
        sessions[0].quit.assert_called_once_with()
        sessions[1].quit.assert_not_called()
        self.assertEqual(sessions[1].command_executor.client_config.timeout, 120)

    def test_login_navigation_budget_is_restored_before_waiting_for_form(self):
        driver = Mock()
        driver.current_url = app.LOGIN_URL
        driver.execute_script.return_value = "interactive"
        config = driver.command_executor.client_config
        config.timeout = 20
        wait = Mock()

        def navigate(url):
            self.assertEqual(url, app.LOGIN_URL)
            driver.set_page_load_timeout.assert_called_once_with(30)
            self.assertEqual(config.timeout, 35)

        def check_form(predicate):
            self.assertEqual(config.timeout, 20)
            self.assertEqual([call.args for call in driver.set_page_load_timeout.call_args_list], [(30,), (15,)])
            self.assertFalse(predicate(driver))
            raise TimeoutException()

        driver.get.side_effect = navigate
        wait.until.side_effect = check_form
        with patch.object(app, "WebDriverWait", return_value=wait):
            with self.assertRaises(TimeoutException):
                app.do_login(driver, logging.getLogger("test_dios_hoy"))
        driver.find_element.assert_not_called()

    def test_navigation_timeout_restores_http_budget_without_touching_form(self):
        driver = Mock()
        config = driver.command_executor.client_config
        config.timeout = 20
        driver.get.side_effect = TimeoutException()
        with patch.object(app, "PAGE_LOAD_TIMEOUT", 25), patch.object(app, "WebDriverWait") as wait:
            with self.assertRaises(TimeoutException):
                app.do_login(driver, logging.getLogger("test_dios_hoy"))
        driver.set_page_load_timeout.assert_called_once_with(25)
        self.assertEqual(config.timeout, 20)
        wait.assert_not_called()
        driver.find_element.assert_not_called()

    def test_unsafe_login_is_not_retried(self):
        driver = Mock()
        with patch.object(app.webdriver, "Chrome", return_value=driver) as start, patch.object(
            app, "do_login", side_effect=RuntimeError("login_envio_inseguro_detectado")
        ):
            with self.assertRaisesRegex(RuntimeError, "login_envio_inseguro_detectado"):
                app.open_authenticated_browser(Mock(), logging.getLogger("test_dios_hoy"))
        start.assert_called_once()
        driver.quit.assert_called_once()

    def test_two_transient_failures_can_recover_on_the_third_session(self):
        sessions = [Mock(), Mock(), Mock()]
        logger = logging.getLogger("test_dios_hoy")
        with patch.object(app.webdriver, "Chrome", side_effect=sessions) as start, patch.object(
            app, "do_login", side_effect=[TimeoutException(), ReadTimeoutError(None, None, "timeout"), None]
        ), self.assertLogs(logger, level="INFO") as logs:
            self.assertIs(app.open_authenticated_browser(Mock(), logger), sessions[2])
        self.assertEqual(start.call_count, 3)
        for session in sessions[:2]:
            session.quit.assert_called_once_with()
        sessions[2].quit.assert_not_called()
        self.assertIn("INFO:test_dios_hoy:login_ok intento=3/3", logs.output)

    def test_three_failures_report_all_attempts_and_close_all_browsers(self):
        sessions = [Mock(), Mock(), Mock()]
        logger = logging.getLogger("test_dios_hoy")
        wrapped = MaxRetryError(None, "/session/private", ReadTimeoutError(None, None, "details omitted"))
        failures = [wrapped, TimeoutException(), ReadTimeoutError(None, None, "timeout")]
        with patch.object(app.webdriver, "Chrome", side_effect=sessions) as start, patch.object(
            app, "do_login", side_effect=failures
        ), self.assertLogs(logger, level="WARNING") as logs:
            with self.assertRaisesRegex(
                RuntimeError,
                r"login_no_confirmado intentos_realizados=3 tipos=MaxRetryError,TimeoutException,ReadTimeoutError",
            ):
                app.open_authenticated_browser(Mock(), logger)
        self.assertEqual(start.call_count, 3)
        self.assertEqual(logs.output, [
            "WARNING:test_dios_hoy:login_fallo intento=1/3 tipo=MaxRetryError causa=ReadTimeoutError",
            "WARNING:test_dios_hoy:login_fallo intento=2/3 tipo=TimeoutException causa=TimeoutException",
            "WARNING:test_dios_hoy:login_fallo intento=3/3 tipo=ReadTimeoutError causa=ReadTimeoutError",
        ])
        for session in sessions:
            session.quit.assert_called_once_with()


    @unittest.skipUnless(os.name == "posix", "process-group cleanup requires POSIX")
    def test_chromedriver_shutdown_does_not_wait_on_http(self):
        service = app.BoundedChromeService()
        process = service.process = Mock(pid=100)
        process.poll.return_value = None
        process.wait.side_effect = [subprocess.TimeoutExpired("chromedriver", 3), 0]
        with patch.object(app.os, "killpg") as signal_group, patch.object(service, "send_remote_shutdown_command") as http:
            service.stop()
        self.assertEqual(
            [call.args for call in signal_group.call_args_list],
            [(100, app.signal.SIGTERM), (100, app.signal.SIGKILL)],
        )
        self.assertTrue(all(call.args == (3,) for call in process.wait.call_args_list))
        http.assert_not_called()
        process.stdin.close.assert_called_once()
        service.process = None
