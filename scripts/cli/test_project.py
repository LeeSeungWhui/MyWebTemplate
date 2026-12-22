"""Public settings and render-time host isolation without binding any listeners."""

import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_deploy_qa import VHOSTS, loadProject, project_values, render_template


class ProjectTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "project.json"
        self.project = loadProject()

    def read(self):
        self.path.write_text(json.dumps(self.project), encoding="utf-8")
        return loadProject(self.path)

    def test_project_domain_validation(self):
        for bad in ("https://a.invalid/", "https://a.invalid ", "https://a..invalid", "https://a.localhost",
                    "https://user@a.invalid", "http://plain.invalid", self.project["live"]["core"]):
            self.project["live"]["api"] = bad
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self.read()

    def test_default_and_consumer_render(self):
        for consumer in (False, True):
            if consumer:
                self.project["name"] = "제품 Demo"
                self.project["live"] = {key: f"https://{key}.example.org" for key in self.project["live"]}
            values = project_values(self.read())
            for key, filename in zip(("WEB", "API", "SHOWCASE", "DEV"), VHOSTS[1:], strict=True):
                host = self.project["live"]["core" if key == "WEB" else key.lower()][8:]
                source = f"nginx/{filename}"
                from render_deploy_qa import DEPLOY, PLACEHOLDER
                placeholders = PLACEHOLDER.findall((DEPLOY / source).read_text())
                rendered = render_template(source, {**dict.fromkeys(placeholders, "/qa"), **values})
                self.assertEqual(rendered.count(f"server_name {host};"), 2)
                if key != "DEV":
                    self.assertIn(f"https://{host}$request_uri", rendered)
                    match = re.search(r"!~\* (\^.*?\$)\)", rendered)
                    if match is None:
                        self.fail(f"Missing SNI check in {source}")
                    pattern = match[1]
                    self.assertRegex(host, pattern)
                    self.assertNotRegex(host.replace(".", "x", 1), pattern)
                if key == "WEB":
                    self.assertIn(f"https://{values['DEV_HOST']}/", rendered)
                if consumer:
                    self.assertNotIn("duckdns", rendered)
