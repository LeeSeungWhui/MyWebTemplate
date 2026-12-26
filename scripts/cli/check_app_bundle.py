"""Expo export의 네이티브 번들·글꼴 크기와 웹 번들의 API 주소를 검사한다."""

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
from lib.Project import loadProject

HBC_LIMIT = 3_000_000
FONT_LIMIT = 100_000
FONT = "Feather"
FONT_TYPES = {"ttf", "otf", "ttc", "woff", "woff2"}


class BundleError(Exception):
    """export가 크기 예산이나 대상 주소 조건을 충족하지 못함."""


def require(condition, message):
    if not condition:
        raise BundleError(message)


def measure(path: Path, limit: int | None = None) -> int:
    """비어 있지 않고 한도 이하인 파일의 바이트 수."""
    size = path.stat().st_size if path.is_file() else 0
    require(size, f"{path}: missing or empty")
    if limit is not None:
        require(size <= limit, f"{path}: {size:,} bytes exceed the {limit:,} limit")
    return size


def check_bundle(directory: Path, api: str, other: str) -> dict[str, int]:
    """export 폴더 하나를 검사하고 측정한 바이트 수를 반환한다. api는 있어야 할 주소, other는 없어야 할 주소."""
    metadata = directory / "metadata.json"
    require(metadata.is_file(), f"{metadata}: missing export")
    try:
        exported = {
            platform: (item["bundle"], [asset["path"] for asset in item["assets"] if asset["ext"].lower() in FONT_TYPES])
            for platform, item in json.loads(metadata.read_text(encoding="utf-8"))["fileMetadata"].items()
        }
    except (ValueError, KeyError, TypeError, AttributeError) as error:
        raise BundleError(f"{metadata}: unreadable metadata: {error!r}") from error
    require(exported.keys() == {"android", "ios"}, f"{metadata}: expected android and ios, found {sorted(exported)}")

    sizes = {}
    for platform, (bundle, fonts) in sorted(exported.items()):
        built = [path.relative_to(directory).as_posix()
                 for path in (directory / "_expo/static/js" / platform).rglob("*.hbc")]
        require(built == [bundle], f"{directory}: expected one {platform} .hbc bundle {bundle}, found {built}")
        sizes[f"{platform} hbc"] = measure(directory / bundle, HBC_LIMIT)
        require(len(fonts) == 1, f"{directory}: expected one {platform} font, found {len(fonts)}")
        font = directory / fonts[0]
        sizes[f"{platform} font"] = measure(font, FONT_LIMIT)
        # 네이티브 자산의 파일 이름은 해시뿐이다. 웹 export가 같은 해시에 원래 이름을 붙인다.
        require(any((directory / "assets").rglob(f"{FONT}.{font.name}.*")), f"{font}: {platform} font is not {FONT}")

    scripts = sorted((directory / "_expo/static/js/web").rglob("*.js"))
    require(scripts, f"{directory}: missing web bundle")
    sizes["web js"] = sum(measure(script) for script in scripts)
    code = b"\n".join(script.read_bytes() for script in scripts)
    for origin, expected in ((api, True), (other, False)):
        found = re.search(re.escape(origin.encode()) + rb"(?![\w.:-])", code) is not None
        require(found is expected, f"{directory}: web bundle must {'' if expected else 'not '}contain {origin}")
    return sizes


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("exports", nargs="+", type=Path, metavar="EXPORT", help="local·live export 폴더 하나씩")
    exports = parser.parse_args().exports
    if sorted(directory.name for directory in exports) != ["live", "local"]:
        parser.error("expected one export folder named local and one named live")
    project = loadProject()
    api = {"local": project["local"]["api"], "live": project["live"]["api"]}
    failed = False
    for directory in exports:
        other = "live" if directory.name == "local" else "local"
        try:
            sizes = check_bundle(directory, api[directory.name], api[other])
        except BundleError as error:
            print(error, file=sys.stderr)
            failed = True
        else:
            print(f"{directory}: " + ", ".join(f"{name} {size:,}" for name, size in sizes.items()))
    sys.exit(failed)


if __name__ == "__main__":
    main()
