"""Safe parsing of untrusted sandbox JUnit XML and coverage JSON artifacts."""

import json
import re
import uuid
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Literal, Optional

from app.config import settings
from app.schemas.schemas import (
    CoverageReportResponse,
    FileCoverageItem,
    TestCaseResultResponse,
)


def _normalize_container_path(raw_path: str) -> str:
    cleaned = (raw_path or "").replace("\\", "/")
    if cleaned.startswith("/workspace/ai_tests/"):
        return "ai_tests/" + cleaned[len("/workspace/ai_tests/") :].lstrip("./")
    for prefix in ("/workspace/src/", "/workspace/"):
        if cleaned.startswith(prefix):
            cleaned = cleaned[len(prefix) :]
    return cleaned.lstrip("./")


def classify_test_origin(
    file_path: str,
    test_name: str = "",
    generated_file_names: Optional[set[str]] = None,
    generated_case_names: Optional[set[str]] = None,
) -> Literal["developer", "ai_generated"]:
    """Classify a JUnit test case accurately as AI-generated or developer-written."""
    norm = (file_path or "").replace("\\", "/").lstrip("./")
    base = Path(norm).name
    if (
        norm.startswith("ai_tests/")
        or "/ai_tests/" in f"/{norm}"
        or "generated_tests/" in norm
        or bool(re.search(r"(?:^|/)suite_\d+/", norm))
        or base.endswith("_ai.py")
        or base.startswith("test_generated_")
    ):
        return "ai_generated"
    if generated_file_names and base in generated_file_names:
        return "ai_generated"
    if generated_case_names and test_name in generated_case_names:
        return "ai_generated"
    return "developer"


def _is_test_file_path(rel_path: str) -> bool:
    norm = rel_path.replace("\\", "/").lstrip("./")
    name = Path(norm).name
    return (
        norm.startswith("tests/")
        or norm.startswith("ai_tests/")
        or "/tests/" in f"/{norm}"
        or name.startswith("test_")
        or name.endswith("_test.py")
    )


def parse_junit_xml(junit_path: Path) -> tuple[dict[str, int], list[TestCaseResultResponse], Optional[str]]:
    """Safely parse JUnit XML produced inside the sandbox container."""
    counts = {"total": 0, "passed": 0, "failed": 0, "skipped": 0, "errors": 0}
    if not junit_path.exists() or not junit_path.is_file() or junit_path.is_symlink():
        return counts, [], "JUnit XML report was not produced by the test runner."

    try:
        size = junit_path.stat().st_size
        if size == 0:
            return counts, [], "JUnit XML report is empty."
        if size > settings.max_artifact_bytes:
            return counts, [], f"JUnit XML exceeds maximum artifact size ({settings.max_artifact_bytes} bytes)."
        raw_xml = junit_path.read_text(encoding="utf-8", errors="replace")
    except OSError as exc:
        return counts, [], f"Failed to read JUnit XML: {exc}"

    # Reject XML DTD / entity declarations to mitigate XXE
    if "<!DOCTYPE" in raw_xml.upper() or "<!ENTITY" in raw_xml.upper():
        return counts, [], "Rejected unsafe XML containing DOCTYPE or ENTITY declarations."

    try:
        root = ET.fromstring(raw_xml)
    except ET.ParseError as exc:
        return counts, [], f"Malformed JUnit XML: {exc}"

    results: list[TestCaseResultResponse] = []
    for case in root.iter("testcase"):
        name = str(case.attrib.get("name") or "unknown_test")
        classname = str(case.attrib.get("classname") or "")
        file_attr = case.attrib.get("file") or ""
        if file_attr:
            file_path = _normalize_container_path(file_attr)
        elif classname:
            if classname.startswith("src.tests."):
                classname = classname[len("src.") :]
            file_path = classname.replace(".", "/") + ".py"
        else:
            file_path = "unknown"

        try:
            duration_ms = int(float(case.attrib.get("time") or 0.0) * 1000)
        except ValueError:
            duration_ms = 0

        failure_el = case.find("failure")
        error_el = case.find("error")
        skipped_el = case.find("skipped")

        status = "passed"
        failure_msg: Optional[str] = None
        traceback_text: Optional[str] = None

        if error_el is not None:
            status = "error"
            failure_msg = (error_el.attrib.get("message") or "Test collection or runtime error").strip()
            traceback_text = (error_el.text or "").strip()[:4000] or None
            counts["errors"] += 1
        elif failure_el is not None:
            status = "failed"
            failure_msg = (failure_el.attrib.get("message") or "Assertion failure").strip()
            traceback_text = (failure_el.text or "").strip()[:4000] or None
            counts["failed"] += 1
        elif skipped_el is not None:
            status = "skipped"
            failure_msg = (skipped_el.attrib.get("message") or "Skipped").strip()
            counts["skipped"] += 1
        else:
            counts["passed"] += 1

        counts["total"] += 1
        origin = classify_test_origin(file_path, name)
        results.append(
            TestCaseResultResponse(
                id=str(uuid.uuid4()),
                test_name=name,
                file_path=file_path,
                test_origin=origin,
                status=status,  # type: ignore[arg-type]
                duration_ms=duration_ms,
                failure_message=failure_msg,
                traceback=traceback_text,
            )
        )

    return counts, results, None


def parse_coverage_json(coverage_path: Path) -> CoverageReportResponse:
    """Safely parse coverage.json, excluding test files from application source coverage."""
    if not coverage_path.exists() or not coverage_path.is_file() or coverage_path.is_symlink():
        return CoverageReportResponse(
            available=False,
            total_percentage=None,
            note="Coverage report unavailable for this test run.",
        )

    try:
        size = coverage_path.stat().st_size
        if size == 0 or size > settings.max_artifact_bytes:
            return CoverageReportResponse(
                available=False,
                total_percentage=None,
                note="Coverage artifact missing or exceeds size limit.",
            )
        payload = json.loads(coverage_path.read_text(encoding="utf-8", errors="replace"))
    except (OSError, json.JSONDecodeError) as exc:
        return CoverageReportResponse(
            available=False,
            total_percentage=None,
            note=f"Invalid coverage JSON artifact: {exc}",
        )

    files_map = payload.get("files")
    if not isinstance(files_map, dict):
        return CoverageReportResponse(
            available=False,
            total_percentage=None,
            note="Coverage JSON contained no file entries.",
        )

    file_items: list[FileCoverageItem] = []
    total_stmts = 0
    covered_stmts = 0

    for raw_file, info in sorted(files_map.items()):
        if not isinstance(info, dict):
            continue
        rel_path = _normalize_container_path(str(raw_file))
        if _is_test_file_path(rel_path):
            continue

        executed = [int(x) for x in (info.get("executed_lines") or [])]
        missing = [int(x) for x in (info.get("missing_lines") or [])]
        summary = info.get("summary") or {}
        num_statements = int(summary.get("num_statements") or (len(executed) + len(missing)))
        covered_count = int(summary.get("covered_lines") or len(executed))
        pct = round((covered_count / num_statements) * 100.0, 2) if num_statements > 0 else 100.0

        total_stmts += num_statements
        covered_stmts += covered_count

        file_items.append(
            FileCoverageItem(
                file_path=rel_path,
                covered_lines=executed,
                missing_lines=missing,
                num_statements=num_statements,
                covered_count=covered_count,
                coverage_percentage=pct,
            )
        )

    if total_stmts == 0 and not file_items:
        return CoverageReportResponse(
            available=False,
            total_percentage=None,
            total_statements=0,
            covered_statements=0,
            files=[],
            note="No application source statements measured in coverage report.",
        )

    total_pct = round((covered_stmts / total_stmts) * 100.0, 2) if total_stmts > 0 else 0.0
    return CoverageReportResponse(
        available=True,
        total_percentage=total_pct,
        total_statements=total_stmts,
        covered_statements=covered_stmts,
        files=file_items,
        note="Measured from application source files only (generated and existing tests excluded).",
    )
