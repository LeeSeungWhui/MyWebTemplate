#!/usr/bin/env python3
"""
MyWebTemplate PST Unit ↔ QA testcase 커버리지 동기화 검사기
"""

from __future__ import annotations

import argparse
import re
import sys
from collections.abc import Iterator
from pathlib import Path

from doc_sync_check_pst import parse_frontmatter

UNIT_GLOBS = (
    "frontend-web/units/FE-WEB-*.md",
    "backend/units/BE-*.md",
)
ACTIVE_QUEUE_GLOB = "set/READY-SET-GO-CHECK-QUEUE-*.md"

UNIT_ID_RE = re.compile(r"(?:FE-WEB|BE)-[A-Z-]+-\d{3}")
TRACE_ROW_RE = re.compile(rf"^\|\s*({UNIT_ID_RE.pattern})\s*\|\s*([^|]+)\|\s*([^|]+)\|$")
TC_ID_RE = re.compile(r"\b(TC-[A-Z]+-\d{3})\b")
TC_RANGE_RE = re.compile(r"\b(TC-[A-Z]+-)(\d{3})~(\d{3})\b")
TC_DEFINITION_RE = re.compile(rf"^\|\s*{TC_ID_RE.pattern}\s*\|", re.MULTILINE)
AC_ID_RE = re.compile(r"\b(AC-\d{2})\b")
AC_RANGE_RE = re.compile(r"\bAC-(\d{2})~(\d{2})\b")
AC_DECLARATION_RE = re.compile(rf"^[-*]\s+{AC_ID_RE.pattern}(?=[:(])(.*)$", re.MULTILINE)
HEADING_RE = re.compile(r"^## (.+)$", re.MULTILINE)


def collect_units(docs_root: Path) -> tuple[dict[str, tuple[dict[str, object], str]], list[str]]:
    units: dict[str, tuple[dict[str, object], str]] = {}
    errors: list[str] = []
    for unit_glob in UNIT_GLOBS:
        for path in sorted(docs_root.glob(unit_glob)):
            unit_id = path.stem.split("_", 1)[0]
            metadata, err, body = parse_frontmatter(path)
            if not UNIT_ID_RE.fullmatch(unit_id) or metadata is None or metadata.get("id") != unit_id:
                errors.append(f"{path.name}: {err or 'invalid or mismatched frontmatter Unit ID'}")
                continue
            if unit_id in units:
                errors.append(f"{path.name}: duplicate Unit ID {unit_id}")
                continue
            units[unit_id] = (metadata, body)
    return units, errors


def expand_case_tokens(coverage_text: str) -> set[str]:
    expanded_ids: set[str] = set()
    for prefix, start_no, end_no in TC_RANGE_RE.findall(coverage_text):
        start = int(start_no)
        end = int(end_no)
        if end < start:
            start, end = end, start
        for seq in range(start, end + 1):
            expanded_ids.add(f"{prefix}{seq:03d}")
    for single_id in TC_ID_RE.findall(coverage_text):
        expanded_ids.add(single_id)
    return expanded_ids


def section(text: str, title: str) -> str:
    headings = list(HEADING_RE.finditer(text))
    for index, heading in enumerate(headings):
        if heading.group(1) == title:
            end = headings[index + 1].start() if index + 1 < len(headings) else len(text)
            return text[heading.end():end]
    return ""


def parse_traceability_rows(text: str) -> dict[str, tuple[set[str], set[str]]]:
    trace = {}
    for line in text.splitlines():
        if matched := TRACE_ROW_RE.fullmatch(line.strip()):
            unit_id, ac_text, tc_text = matched.groups()
            ac_ids = set(AC_ID_RE.findall(ac_text))
            for first, last in AC_RANGE_RE.findall(ac_text):
                ac_ids.update(f"AC-{number:02d}" for number in range(int(first), int(last) + 1))
            trace[unit_id] = (ac_ids, expand_case_tokens(tc_text))
    return trace


def table_rows(text: str, header: tuple[str, ...]) -> Iterator[tuple[str, ...]]:
    """Read a table by its leading columns, ignoring pipe characters in later prose."""
    width = len(header)
    lines = iter(text.splitlines())
    for line in lines:
        if tuple(cell.strip() for cell in line.strip().split("|")[1:-1])[:width] == header:
            next(lines, None)  # Markdown delimiter row.
            break
    for line in lines:
        line = line.strip()
        if not line.startswith("|"):
            break
        cells = tuple(cell.strip() for cell in line.split("|", width + 1)[1:-1])
        if len(cells) == width:
            yield cells


def collect_active_units(docs_root: Path, errors: list[str]) -> set[str]:
    queues = []
    for path in sorted(docs_root.glob(ACTIVE_QUEUE_GLOB)):
        metadata, _, body = parse_frontmatter(path)
        if metadata and metadata.get("type") == "go_check_queue" and metadata.get("status") == "active":
            queues.append(body)
    if len(queues) != 1:
        errors.append(f"expected one active Ready-Set Go-Check queue, found {len(queues)}")
        return set()

    units: set[str] = set()
    for order, unit_id in table_rows(queues[0], ("order", "unit_id")):
        if not order.isdecimal() or not UNIT_ID_RE.fullmatch(unit_id):
            errors.append(f"invalid active queue row: {order} | {unit_id}")
        elif unit_id in units:
            errors.append(f"duplicate active queue Unit: {unit_id}")
        else:
            units.add(unit_id)
    if not units:
        errors.append("active Ready-Set Go-Check queue has no Units")
    return units


def parse_detailed_traceability(text: str) -> dict[str, dict[str, set[str]]]:
    trace: dict[str, dict[str, set[str]]] = {}
    for _, unit_id, ac_id, tc_text in table_rows(text, ("Queue", "Unit", "AC", "TC")):
        trace.setdefault(unit_id, {}).setdefault(ac_id, set()).update(expand_case_tokens(tc_text))
    return trace


def check_scenario(
    unit_id: str,
    unit: tuple[dict[str, object], str],
    scenario: Path,
    catalog: set[str],
    summary: tuple[set[str], set[str]],
    detail: dict[str, set[str]],
) -> list[str]:
    metadata, body = unit
    declared = {
        ac_id: expand_case_tokens(description.rpartition("→")[2].split(" (", 1)[0])
        if "→" in description else set()
        for ac_id, description in AC_DECLARATION_RE.findall(section(body, "12. 완료 기준"))
    }
    if not declared:
        return [f"{unit_id}: no AC declarations in ## 12. 완료 기준"]

    mapped_acs, mapped_cases = summary
    verified_cases = expand_case_tokens(str(metadata.get("verification", "")))
    scenario_cases: set[str] = set()
    execution: dict[str, set[str]] = {}
    errors: list[str] = []
    for ac_id, tc_ids in sorted(declared.items()):
        if not tc_ids:
            errors.append(f"{unit_id} {ac_id}: missing Unit AC arrow testcase")
    for row_id, ac_text, tc_text in table_rows(
        section(scenario.read_text(encoding="utf-8"), "실행 행: AC ↔ TC ↔ 단계"),
        ("row_id", "AC", "tc_id"),
    ):
        tc_ids = expand_case_tokens(tc_text)
        if not tc_ids:
            errors.append(f"{unit_id} {row_id}: execution row has no testcase ID")
        scenario_cases.update(tc_ids)
        # The broad Prove row is not evidence of an individual AC execution mapping.
        ac_ids = AC_ID_RE.findall(ac_text)
        if not ac_ids and ac_text != "위 AC 전체":
            errors.append(f"{unit_id} {row_id}: execution row has no AC ID")
        for ac_id in ac_ids:
            execution.setdefault(ac_id, set()).update(tc_ids)

    comparisons = [
        ("QA execution AC", set(declared), set(execution)),
        ("summary Traceability AC", set(declared), mapped_acs),
        ("detailed Traceability AC", set(declared), set(detail)),
        ("individual AC testcase", scenario_cases, {case for cases in execution.values() for case in cases}),
        ("verification testcase", scenario_cases, verified_cases),
        ("summary Traceability testcase", scenario_cases, mapped_cases),
    ]
    comparisons.extend(
        (f"{ac_id} Traceability testcase", execution[ac_id], detail[ac_id])
        for ac_id in sorted(execution.keys() & detail.keys())
    )
    comparisons.extend(
        (f"{ac_id} Unit AC arrow testcase", declared[ac_id], execution[ac_id])
        for ac_id in sorted(declared.keys() & execution.keys())
    )
    for label, expected, actual in comparisons:
        if missing := expected - actual:
            errors.append(f"{unit_id}: missing {label}: {', '.join(sorted(missing))}")
        if extra := actual - expected:
            errors.append(f"{unit_id}: unexpected {label}: {', '.join(sorted(extra))}")
    if missing_cases := scenario_cases - catalog:
        errors.append(f"{unit_id}: scenario testcase missing in v2 QA master: {', '.join(sorted(missing_cases))}")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description="MyWebTemplate PST QA case sync checker")
    parser.add_argument("repo_root", nargs="?", default=".", help="Repository root")
    parser.add_argument("--docs-dir", default="docs", help="Docs directory to inspect (docs or docs_new)")
    args = parser.parse_args()

    repo_root = Path(args.repo_root).resolve()
    docs_root = repo_root / args.docs_dir
    qa_path = docs_root / "ops/qa-master-test-cases.md"
    if not qa_path.exists():
        print(f"[FAIL] QA file not found: {qa_path}")
        return 1

    qa_text = qa_path.read_text(encoding="utf-8")
    actual_units, errors = collect_units(docs_root)
    active_units = collect_active_units(docs_root, errors)
    mapped_units = parse_traceability_rows(qa_text)
    active_trace = section(qa_text, "AC Traceability (Unit ↔ Case)")
    active_summary = parse_traceability_rows(active_trace)
    active_detail = parse_detailed_traceability(active_trace)
    active_catalog = set(TC_DEFINITION_RE.findall(section(qa_text, "v2 실행 케이스")))
    actual_tc_ids = set(TC_DEFINITION_RE.findall(qa_text))
    referenced_tc_ids = {case for _, cases in mapped_units.values() for case in cases}

    warnings: list[str] = []

    for unit_id in sorted(actual_units.keys() - mapped_units.keys()):
        errors.append(f"unit missing in AC Traceability: {unit_id}")
    for unit_id in sorted(mapped_units.keys() - actual_units.keys()):
        errors.append(f"mapped unit does not exist as file: {unit_id}")

    for unit_id, (_, tc_ids) in sorted(mapped_units.items()):
        for tc_id in sorted(tc_ids):
            if tc_id not in actual_tc_ids:
                errors.append(f"{unit_id} references missing testcase id: {tc_id}")

    for unit_id in sorted((active_summary.keys() | active_detail.keys()) - active_units):
        errors.append(f"{unit_id}: active Traceability references a Unit outside the active queue")
    for unit_id in sorted(actual_units.keys() - active_units):
        if (docs_root / "qa" / f"QA-{unit_id}.md").is_file():
            errors.append(f"{unit_id}: QA scenario references a Unit outside the active queue")

    scenario_count = 0
    for unit_id in sorted(active_units):
        unit = actual_units.get(unit_id)
        summary = active_summary.get(unit_id)
        scenario = docs_root / "qa" / f"QA-{unit_id}.md"
        if unit is None:
            errors.append(f"{unit_id}: active queue Unit document is missing")
        if summary is None:
            errors.append(f"{unit_id}: active queue Traceability summary is missing")
        scenario_found = scenario.is_file()
        if not scenario_found:
            errors.append(f"{unit_id}: active queue QA scenario file is missing")
        if unit is None or summary is None or not scenario_found:
            continue
        scenario_count += 1
        errors.extend(check_scenario(
            unit_id,
            unit,
            scenario,
            active_catalog,
            summary,
            active_detail.get(unit_id, {}),
        ))

    unreferenced_tc = sorted(actual_tc_ids - referenced_tc_ids)
    if unreferenced_tc:
        warnings.append(
            f"unreferenced testcase ids: {', '.join(unreferenced_tc[:20])}"
            + (" ..." if len(unreferenced_tc) > 20 else "")
        )

    print("== MyWeb PST QA Case Sync Check ==")
    print(f"repo: {repo_root}")
    print(f"docs_dir: {docs_root}")
    print(f"units(found): {len(actual_units)}")
    print(f"traceability rows: {len(mapped_units)}")
    print(f"active queue units: {len(active_units)}")
    print(f"active scenarios checked: {scenario_count}")
    print(f"testcases(found): {len(actual_tc_ids)}")
    print(f"errors: {len(errors)} warnings: {len(warnings)}")
    for message in errors:
        print(f"[ERROR] {message}")
    for message in warnings:
        print(f"[WARN]  {message}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
