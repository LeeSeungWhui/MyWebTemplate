"""Private configuration and loopback port guard tests without DB or app startup."""

import configparser
import errno
import os
import socket
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import local_dev as local


class LocalConfigTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.ini = Path(directory.name) / "runtime.ini"
        self.config = configparser.ConfigParser(interpolation=None)
        self.config.read_dict({"SERVER": {"runtime": "TEST"}, "DATABASE": {
            "type": "postgresql", "database": "mywebtemplate_test", "host": "127.0.0.1",
            "port": "45678", "user": "myweb_app", "password": "test-only",
        }})

    def write(self):
        with self.ini.open("w") as output:
            self.config.write(output)

    def test_reject_wrong_endpoint_database_role_and_driver(self):
        self.write()
        self.assertEqual(local.check_config(self.ini, 45678)["DATABASE"]["user"], "myweb_app")
        for key, value in (("host", "localhost"), ("port", "5432"), ("database", "other_test"),
                           ("user", "myweb_migrator"), ("type", "sqlite")):
            previous = self.config["DATABASE"][key]
            self.config["DATABASE"][key] = value
            self.write()
            with self.subTest(key=key), self.assertRaises(local.LocalError):
                local.check_config(self.ini, 45678)
            self.config["DATABASE"][key] = previous
        self.config["DATABASE_MIGRATOR"] = self.config["DATABASE"]
        self.write()
        with self.assertRaises(local.LocalError):
            local.check_config(self.ini, 45678)

    def test_reject_public_symlink_or_shared_configuration(self):
        self.write()
        self.ini.chmod(0o644)
        with self.assertRaises(local.LocalError):
            local.private(self.ini)
        self.ini.chmod(0o600)
        linked = self.ini.with_suffix(".linked")
        linked.symlink_to(self.ini)
        with self.assertRaises(local.LocalError):
            local.private(linked)
        os.link(self.ini, self.ini.with_suffix(".shared"))
        with self.assertRaises(local.LocalError):
            local.private(self.ini)

    def test_ipv6_only_port_conflict_is_not_adopted(self):
        try:
            with socket.socket(socket.AF_INET6) as owner:
                owner.bind(("::1", 0))
                port = owner.getsockname()[1]
                with self.assertRaisesRegex(local.LocalError, f"::1.*{port}"):
                    local.check_port(port)
                self.assertEqual(owner.getsockname()[1], port)
        except OSError as error:
            if error.errno in {errno.EAFNOSUPPORT, errno.EPROTONOSUPPORT, errno.EADDRNOTAVAIL}:
                self.skipTest("IPv6 loopback unavailable")
            raise

    def test_no_overwrite_of_existing_config(self):
        self.write()
        original = self.ini.read_bytes()
        with self.assertRaises(FileExistsError):
            local.write_private(self.ini, "replacement")
        self.assertEqual(self.ini.read_bytes(), original)
