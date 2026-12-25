"""Nitro 산출물 CSS·SBOM·라우트 JS 예산 검증기의 단위 테스트."""

import json
import random
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))

from check_ui_artifact import ROUTE_JS_LIMIT, ArtifactError, check_budget, check_consumer_off, check_css  # noqa: E402

BASE_CSS = """
.ui-test{max-width:33.75rem;padding:0.25rem;border-radius:0.5rem}
.disabled\\:opacity-55{opacity:.55}
dialog[data-variant="modal"]{opacity:0}
dialog::backdrop{background:#000}
dialog{transition:display .2s allow-discrete}
@starting-style{dialog[open]{opacity:1}}
@keyframes myweb-toast-in{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion: reduce){dialog{transition-duration:.01ms}}
"""


class CheckCssTest(unittest.TestCase):
    """컴파일 CSS 단위·문맥 판정."""

    def write_css(self, body):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        (root / "public" / "assets").mkdir(parents=True)
        (root / "public" / "assets" / "app.css").write_text(body, encoding="utf-8")
        return root

    def test_rem_compiled_css_passes(self):
        result = check_css(self.write_css(BASE_CSS), "web")
        self.assertEqual(result["cssFiles"], 1)

    def test_forbidden_fixed_layout_px_rejected(self):
        with self.assertRaises(ArtifactError):
            check_css(self.write_css(f"{BASE_CSS}.w-\\[440px\\]{{max-width:440px}}"), "web")

    def test_hairline_and_zero_allowed(self):
        body = f"{BASE_CSS}.a{{border-width:1px;outline:2px solid red;--tw-ring-offset-width:0px}}"
        check_css(self.write_css(body), "web")

    def test_hairline_out_of_range_rejected(self):
        with self.assertRaises(ArtifactError):
            check_css(self.write_css(f"{BASE_CSS}.a{{border-width:3px}}"), "web")

    def test_breakpoint_query_allowed(self):
        check_css(self.write_css(f"{BASE_CSS}@media (width>=768px){{.a{{display:block}}}}"), "web")

    def test_unknown_query_breakpoint_rejected(self):
        with self.assertRaises(ArtifactError):
            check_css(self.write_css(f"{BASE_CSS}@media (width>=700px){{.a{{display:block}}}}"), "web")

    def test_shadow_offsets_allowed(self):
        body = (BASE_CSS + ".a{--tw-shadow:0 1px .125rem 0 #0000001a;"
                "box-shadow:inset -2px +1px .25rem rgb(1,2,3),rgba(0,0,0,.5) 1px -2px .5rem}")
        check_css(self.write_css(body), "web")

    def test_only_offset_and_generated_ring_width_are_exempt(self):
        for value in (
            "box-shadow:0 1px 2px", "box-shadow:1px 0 0 -1px", "text-shadow:1px 2px black",
            "--tw-shadow:0 0 1px", "--tw-shadow:3px 0", "box-shadow:0 0 red,0 0 2px rgb(1,2,3)",
            "box-shadow:calc(1rem + 1rem) 0 1px", "box-shadow:0 0 var(--blur,1px)",
            "--tw-ring-shadow:0 0 0 3px red", "--tw-ring-shadow:1px 0 0 0 red", "--tw-ring-color:1px",
            "--tw-ring-shadow:0 0 0 1px red,0 0 0 2px", "--tw-ring-offset-width:-2px",
            "height:4PX", "width:1e2px", "width:-1.2e+2PX",
        ):
            with self.subTest(value=value), self.assertRaises(ArtifactError):
                check_css(self.write_css(BASE_CSS + ".a{" + value + "}"), "web")
        check_css(self.write_css(BASE_CSS + ".a{--tw-ring-shadow:var(--tw-ring-inset,) 0 0 0 "
                                 "calc(2px + var(--tw-ring-offset-width)) var(--tw-ring-color,currentcolor);"
                                 "--tw-inset-ring-shadow:inset 0 0 0 1px red}"), "web")

    def test_quoted_and_url_text_are_not_lengths(self):
        check_css(self.write_css(BASE_CSS + '.a{content:"};width:500px";background:url(a/5px.png)}'), "web")

    def test_named_queries_apply_the_same_breakpoints(self):
        for prefix in ("@media screen and", "@container card"):
            with self.subTest(prefix=prefix), self.assertRaises(ArtifactError):
                check_css(self.write_css(BASE_CSS + prefix + " (width>3e2PX){.a{display:flex}}"), "web")


    def test_escaped_utility_selector_is_not_content(self):
        check_css(self.write_css(f"{BASE_CSS}.\\\\!px-4{{padding-inline:1rem}}"), "web")

    def test_sr_only_clip_allowed(self):
        check_css(self.write_css(f"{BASE_CSS}.sr-only{{width:1px;height:1px;margin:-1px}}"), "web")

    def test_sr_only_large_width_rejected(self):
        with self.assertRaises(ArtifactError):
            check_css(self.write_css(f"{BASE_CSS}.sr-only{{width:400px}}"), "web")

    def test_container_breakpoint_allowed(self):
        body = f"{BASE_CSS}@media (width>=1280px){{.container{{max-width:1280px}}}}"
        check_css(self.write_css(body), "web")

    def test_container_unknown_width_rejected(self):
        with self.assertRaises(ArtifactError):
            check_css(self.write_css(f"{BASE_CSS}.container{{max-width:700px}}"), "web")

    def test_preflight_preferences_allowed(self):
        body = (f"{BASE_CSS}::file-selector-button{{margin-inline-end:4px}}"
                ":where(select:is([multiple],[size])) optgroup option{padding-inline-start:20px}")
        check_css(self.write_css(body), "web")

    def test_unbounded_radius_allowed(self):
        check_css(self.write_css(f"{BASE_CSS}.rounded-full{{border-radius:2147483647px}}"), "web")

    def test_unresolved_directive_rejected(self):
        with self.assertRaises(ArtifactError):
            check_css(self.write_css(f'{BASE_CSS}@source "../../ui";'), "web")

    def test_missing_rem_rejected(self):
        body = BASE_CSS.replace("33.75rem", "540px").replace("0.25rem", "4px").replace("0.5rem", "8px")
        with self.assertRaises(ArtifactError):
            check_css(self.write_css(body), "web")

    def test_showcase_tokens_require_isolation(self):
        token_css = f"{BASE_CSS}:root{{--hero-surface:#0b5d52;--tooltip-bg:#152326}}"
        with self.assertRaises(ArtifactError):
            check_css(self.write_css(token_css), "web")
        check_css(self.write_css(token_css), "showcase")


class RetiredDependencyTest(unittest.TestCase):
    """Core OFF SBOM의 은퇴 의존성 검사 훅."""

    def make_tree(self, dependencies):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        (root / "server").mkdir()
        (root / "server" / "index.mjs").write_text("export {};\n", encoding="utf-8")
        (root / "public").mkdir()
        (root / "public" / "client.js").write_text("const ready = true;\n", encoding="utf-8")
        sbom = root / "sbom.json"
        sbom.write_text(json.dumps([{"name": "@myweb/web", "dependencies": dependencies}]), encoding="utf-8")
        return root, sbom

    def test_present_retired_package_rejected(self):
        root, sbom = self.make_tree({
            "@myweb/ui": {"version": "0.0.0"},
            "react": {"version": "19.3.1"},
            "valtio": {"version": "2.3.2"},
        })
        with self.assertRaises(ArtifactError):
            check_consumer_off(root, sbom, ["valtio"])

    def test_nested_optional_retired_package_rejected(self):
        root, sbom = self.make_tree({
            "@myweb/ui": {"optionalDependencies": {"valtio": {"version": "2.3.2"}}}, "react": {},
        })
        with self.assertRaises(ArtifactError):
            check_consumer_off(root, sbom, ["valtio"])


    def test_absent_retired_package_passes(self):
        root, sbom = self.make_tree({
            "@myweb/ui": {"version": "0.0.0"},
            "react": {"version": "19.3.1"},
            "zustand": {"version": "5.1.0"},
        })
        check_consumer_off(root, sbom, ["valtio", "proxy-compare"])

    def test_no_retired_argument_keeps_current_tree(self):
        root, sbom = self.make_tree({
            "@myweb/ui": {"version": "0.0.0"},
            "react": {"version": "19.3.1"},
            "valtio": {"version": "2.3.2"},
        })
        check_consumer_off(root, sbom)


class RouteBudgetTest(unittest.TestCase):
    """Start manifest의 화면별 초기 JS 합산."""

    ROUTES = {
        "__root__": {"children": ["/", "/_protected", "/api/bff/$"], "preloads": ["/assets/entry.js"]},
        "/": {"preloads": ["/assets/home.js"]},
        "/_protected": {"children": ["/_protected/tasks/"], "preloads": ["/assets/layout.js"]},
        "/_protected/tasks/": {"preloads": ["/assets/tasks.js", "/assets/entry.js"]},
    }

    def make_artifact(self, scripts, routes=None):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        (root / "server").mkdir()
        (root / "server/_tanstack-start-manifest_v-test.mjs").write_text(
            f"export const tsrStartManifest = () => ({{ routes: {json.dumps(routes or self.ROUTES)} }});\n", encoding="utf-8")
        (root / "public/assets").mkdir(parents=True)
        for name, source in {**dict.fromkeys(("entry", "home", "layout", "tasks"), b"export {};"), **scripts}.items():
            (root / f"public/assets/{name}.js").write_bytes(source)
        return root

    @staticmethod
    def noise(size):
        """gzip으로 줄지 않는 고정 바이트."""
        return b"/*" + random.Random(1).randbytes(size).replace(b"*/", b"..") + b"*/"

    def test_screens_add_their_layouts_once_and_ignore_api_routes(self):
        result = check_budget(self.make_artifact({}))
        self.assertEqual(list(result["routes"]), ["/", "/tasks"])
        self.assertEqual(result["routes"]["/tasks"] * 2, result["routes"]["/"] * 3)
        self.assertEqual(result["largest"], result["routes"]["/tasks"])

    def test_each_screen_has_its_own_limit(self):
        half = self.noise(ROUTE_JS_LIMIT // 2 + 1)
        check_budget(self.make_artifact({"home": half, "tasks": half}))
        with self.assertRaisesRegex(ArtifactError, r"\{'/tasks': \d+\}"):
            check_budget(self.make_artifact({"layout": half, "tasks": half}))

    def test_static_imports_count_even_when_the_manifest_omits_them(self):
        large = self.noise(ROUTE_JS_LIMIT)
        for source in (b'import{a}from"./shared.js";', b'import"./shared.js";', b"export * from './shared.js';"):
            with self.subTest(source=source), self.assertRaisesRegex(ArtifactError, "'/': "):
                check_budget(self.make_artifact({"home": source, "shared": large}))
        with self.assertRaisesRegex(ArtifactError, "missing script gone.js"):
            check_budget(self.make_artifact({"home": b'import"./gone.js";'}))

    def test_import_cycles_end_and_deferred_scripts_are_only_reported(self):
        result = check_budget(self.make_artifact({
            "home": b'import"./entry.js";const pdf=()=>import("./pdf.js");', "entry": b'import"./home.js";',
            "pdf": self.noise(ROUTE_JS_LIMIT * 2),
        }))
        self.assertEqual(result["deferredScripts"], 1)
        self.assertGreater(result["deferredBytes"], ROUTE_JS_LIMIT)

    def test_unusable_manifest_fails(self):
        for routes in ({"__root__": {"children": []}}, {**self.ROUTES, "/": {"preloads": []}},
                       {**self.ROUTES, "/lost": {"preloads": ["/assets/home.js"]}}):
            with self.subTest(routes=routes), self.assertRaises(ArtifactError):
                check_budget(self.make_artifact({}, routes))
        root = self.make_artifact({})
        manifest = root / "server/_tanstack-start-manifest_v-test.mjs"
        manifest.write_text("throw new Error('broken');\n", encoding="utf-8")
        with self.assertRaisesRegex(ArtifactError, "could not be read"):
            check_budget(root)
        manifest.unlink()
        with self.assertRaisesRegex(ArtifactError, "found 0"):
            check_budget(root)


if __name__ == "__main__":
    unittest.main()
