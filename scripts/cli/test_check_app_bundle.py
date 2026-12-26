"""작은 가짜 export로 App 번들 예산과 대상 주소 검사를 확인한다."""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_app_bundle import FONT_LIMIT, HBC_LIMIT, BundleError, check_bundle

SCRIPT = Path(__file__).resolve().with_name("check_app_bundle.py")
PROJECT = json.loads((SCRIPT.parents[2] / "frontend-web/project.json").read_text(encoding="utf-8"))
API = {target: PROJECT[target]["api"] for target in ("local", "live")}
FONT = "ca4b48e04dc1ce10bfbddb262c8b835f"
FEATHER = {"path": f"assets/{FONT}", "ext": "ttf"}
WEB = "_expo/static/js/web/index-1.js"


def bundle(platform):
    return f"_expo/static/js/{platform}/index-1.hbc"


class AppBundleTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.local = self.export("local")

    def export(self, target, api=None):
        """실제 export와 같은 경로와 metadata.json을 가진 폴더."""
        directory = self.root / target
        for name, content in {
            **{bundle(platform): b"hermes" for platform in ("android", "ios")},
            f"assets/{FONT}": b"font", f"assets/node_modules/Fonts/Feather.{FONT}.ttf": b"font",
            WEB: rf'JSON.parse("{{\"extra\":{{\"api\":\"{api or API[target]}\"}}}}")'.encode(),
        }.items():
            self.write(directory / name, content)
        self.metadata(directory, {platform: {"bundle": bundle(platform), "assets": [FEATHER]}
                                  for platform in ("android", "ios")})
        return directory

    def write(self, path, content):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)

    def metadata(self, directory, platforms):
        self.write(directory / "metadata.json", json.dumps({"version": 0, "fileMetadata": platforms}).encode())

    def edit(self, platform, **values):
        path = self.local / "metadata.json"
        platforms = json.loads(path.read_text(encoding="utf-8"))["fileMetadata"]
        platforms[platform].update(values)
        self.metadata(self.local, platforms)

    def resize(self, name, size):
        with (self.local / name).open("r+b") as file:
            file.truncate(size)

    def check(self):
        return check_bundle(self.local, API["local"], API["live"])

    def refuse(self, message):
        with self.assertRaisesRegex(BundleError, message):
            self.check()

    def test_sizes_up_to_the_limits_pass(self):
        for platform in ("android", "ios"):
            self.resize(bundle(platform), HBC_LIMIT)
        self.resize(f"assets/{FONT}", FONT_LIMIT)
        self.assertEqual(self.check(), {
            "android hbc": 3_000_000, "android font": 100_000, "ios hbc": 3_000_000, "ios font": 100_000,
            "web js": (self.local / WEB).stat().st_size,
        })

    def test_each_native_bundle_exists_once_within_the_limit(self):
        for platform in ("android", "ios"):
            path = self.local / bundle(platform)
            for size, message in ((HBC_LIMIT + 1, "3,000,001 bytes exceed"), (0, "missing or empty")):
                with self.subTest(platform=platform, size=size):
                    self.resize(bundle(platform), size)
                    self.refuse(message)
                    self.write(path, b"hermes")
            with self.subTest(platform=platform, case="second bundle"):
                extra = path.with_name("index-2.hbc")
                self.write(extra, b"stale")
                self.refuse(f"expected one {platform} .hbc bundle")
                extra.unlink()
            with self.subTest(platform=platform, case="plain JavaScript"):
                script = path.with_suffix(".js")
                path.rename(script)
                self.edit(platform, bundle=script.relative_to(self.local).as_posix())
                self.refuse(f"expected one {platform} .hbc bundle")
                script.rename(path)
                self.refuse(f"expected one {platform} .hbc bundle")
                self.edit(platform, bundle=bundle(platform))
            with self.subTest(platform=platform, case="missing"):
                path.unlink()
                self.refuse(f"expected one {platform} .hbc bundle")
                self.write(path, b"hermes")
        self.check()

    def test_each_platform_ships_only_a_small_feather_font(self):
        self.write(self.local / "assets/other", b"font")
        self.write(self.local / "assets/node_modules/Fonts/MaterialIcons.other.ttf", b"font")
        image = {"path": "assets/0a328cd9", "ext": "png"}
        for platform in ("android", "ios"):
            for assets, message in (
                ([image], f"expected one {platform} font, found 0"),
                *(([FEATHER, image, {"path": "assets/other", "ext": extension}], f"expected one {platform} font, found 2")
                  for extension in ("ttf", "TTF", "otf", "woff2")),
                ([{"path": "assets/absent", "ext": "ttf"}], "absent: missing or empty"),
                ([{"path": "assets/other", "ext": "ttf"}], f"{platform} font is not Feather"),
            ):
                with self.subTest(platform=platform, assets=assets):
                    self.edit(platform, assets=assets)
                    self.refuse(message)
            self.edit(platform, assets=[image, FEATHER])
            self.check()
        self.resize(f"assets/{FONT}", FONT_LIMIT + 1)
        self.refuse("100,001 bytes exceed the 100,000 limit")

    def test_the_web_bundle_holds_only_the_api_of_its_target(self):
        local, live = (f'"{API[target]}"'.encode() for target in ("local", "live"))
        for content, message in (
            (b"", "missing or empty"),
            (b"no address", f"must contain {API['local']}"),
            (live, f"must contain {API['local']}"),
            (local + live, f"must not contain {API['live']}"),
            # A longer address that only starts like the expected one.
            (f'"{API["local"]}0"'.encode(), f"must contain {API['local']}"),
        ):
            with self.subTest(content=content):
                self.write(self.local / WEB, content)
                self.refuse(message)
        self.write(self.local / WEB, local)
        self.write(self.local / "_expo/static/js/web/chunk-2.js", live)
        self.refuse("must not contain")
        for path in (self.local / WEB).parent.iterdir():
            path.unlink()
        self.refuse("missing web bundle")

    def test_unreadable_metadata_is_refused(self):
        path = self.local / "metadata.json"
        platform = {"bundle": bundle("ios"), "assets": []}
        for content, message in (
            ("{", "unreadable metadata"), ("[]", "unreadable metadata"), ("{}", "unreadable metadata"),
            ('{"fileMetadata": []}', "unreadable metadata"),
            ('{"fileMetadata": {"android": {}, "ios": {}}}', "unreadable metadata"),
            (json.dumps({"fileMetadata": {"ios": platform}}), "expected android and ios"),
            (json.dumps({"fileMetadata": dict.fromkeys(("android", "ios", "tvos"), platform)}), "expected android and ios"),
        ):
            with self.subTest(content=content):
                self.write(path, content.encode())
                self.refuse(message)
        path.unlink()
        self.refuse("missing export")

    def run_cli(self, *exports):
        return subprocess.run([sys.executable, "-B", str(SCRIPT), *map(str, exports)],
                              capture_output=True, text=True, check=False)

    def test_the_cli_reads_both_targets_from_the_project_file(self):
        live = self.export("live")
        result = self.run_cli(self.local, live)
        self.assertEqual((result.returncode, result.stderr), (0, ""))
        self.assertIn(f"{live}: android hbc 6, android font 4, ios hbc 6, ios font 4, web js ", result.stdout)

        # Each folder is reported, so one failure does not hide the other.
        self.export("local", API["live"])
        self.export("live", API["local"])
        result = self.run_cli(self.local, live)
        self.assertEqual(result.returncode, 1)
        for target in ("local", "live"):
            self.assertIn(f"must contain {API[target]}", result.stderr)

    def test_the_cli_needs_both_exports_by_name(self):
        live = self.export("live")
        for exports in ((self.local,), (live,), (self.local, self.local), (self.local, live, live), (self.root, live)):
            with self.subTest(exports=exports):
                result = self.run_cli(*exports)
                self.assertEqual(result.returncode, 2)
                self.assertIn("named local", result.stderr)
        result = self.run_cli(self.local, self.root / "absent/live")
        self.assertEqual(result.returncode, 1)
        self.assertIn("missing export", result.stderr)


if __name__ == "__main__":
    unittest.main()
