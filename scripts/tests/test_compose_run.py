"""Tests for scripts/compose_run.py: which settings it fills into each stack's env file.

Standard library only, like the script:

    python -m unittest discover -s scripts/tests
"""

from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import compose_run


class DevUserPasswordTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.config = mock.patch.object(compose_run, "CONFIG", Path(self.temp.name))
        self.config.start()

    def tearDown(self) -> None:
        self.config.stop()
        self.temp.cleanup()

    def test_only_the_dev_stack_gets_the_dev_user_password(self) -> None:
        dev = compose_run.read_env(compose_run.prepare_env("dev", None, None))
        deploy = compose_run.read_env(
            compose_run.prepare_env("deploy", ":80", "ops@example.com")
        )

        self.assertEqual(dev.get("DEV_USER_PASSWORD"), "Ab123456")
        self.assertNotIn("DEV_USER_PASSWORD", deploy)


class MailSettingsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.config = mock.patch.object(compose_run, "CONFIG", Path(self.temp.name))
        self.config.start()

    def tearDown(self) -> None:
        self.config.stop()
        self.temp.cleanup()

    def test_mail_values_are_generated_once_and_kept_on_every_later_run(self) -> None:
        first = compose_run.read_env(
            compose_run.prepare_env("deploy", ":80", "ops@example.com")
        )
        second = compose_run.read_env(
            compose_run.prepare_env("deploy", None, None, "mail.example.test")
        )

        for key in ("MAIL_SERVER_PASSWORD", "MAIL_CLI_PASSWORD", "MAIL_DIR"):
            self.assertTrue(first.get(key), f"{key} was not generated")
            self.assertEqual(second.get(key), first.get(key), f"{key} changed")
        self.assertRegex(first["MAIL_SERVER_PASSWORD"], r"^[0-9a-f]{64}$")
        self.assertNotEqual(first["MAIL_SERVER_PASSWORD"], first["MAIL_CLI_PASSWORD"])

    def hostname(self, domain: str | None, mail_domain: str | None) -> str | None:
        env = compose_run.prepare_env("deploy", domain, "ops@example.com", mail_domain)
        return compose_run.read_env(env).get("MAIL_HOSTNAME")

    def test_the_mail_server_greets_with_the_site_domain(self) -> None:
        self.assertEqual(
            self.hostname("armada.example.test", "mail.example.test"),
            "armada.example.test",
        )

    def test_a_site_on_a_bare_port_greets_with_the_mail_domain(self) -> None:
        self.assertEqual(self.hostname(":80", "mail.example.test"), "mail.example.test")

    def test_the_greeting_follows_a_change_of_site_domain(self) -> None:
        self.hostname("armada.example.test", "mail.example.test")

        self.assertEqual(self.hostname("new.example.test", None), "new.example.test")

    def test_no_greeting_is_set_while_mail_is_off(self) -> None:
        self.assertIsNone(self.hostname("armada.example.test", None))


if __name__ == "__main__":
    unittest.main()
