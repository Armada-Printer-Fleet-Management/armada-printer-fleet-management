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

        self.assertEqual(dev.get("DEV_USER_PASSWORD"), "123456")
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


if __name__ == "__main__":
    unittest.main()
