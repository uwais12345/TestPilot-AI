"""Tests for AST parsing, syntax errors, duplicates, Ruff/Bandit normalization, and SQLite persistence."""

import io
import subprocess
import zipfile
from pathlib import Path

import pytest

from app.models.entities import AnalysisRun, Finding, Project
from app.services.exceptions import ScannerExecutionError
from app.services.parser_service import parse_project_workspace
from app.services.quality_service import evaluate_code_quality
from app.services.security_analysis_service import normalize_bandit_severity, run_bandit_analysis
from app.services.static_analysis_service import normalize_ruff_severity, run_ruff_analysis


def _make_zip(entries: dict[str, str]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, content in entries.items():
            zf.writestr(name, content)
    return buf.getvalue()


def test_ast_parser_extracts_symbols_dependencies_and_handles_syntax_errors(tmp_path: Path):
    (tmp_path / "requirements.txt").write_text("httpx>=0.28.0\npydantic==2.10.4\n", encoding="utf-8")
    (tmp_path / "pyproject.toml").write_text(
        '[project]\nname = "demo"\ndependencies = ["fastapi>=0.115"]\n',
        encoding="utf-8",
    )
    (tmp_path / "helper.py").write_text(
        "import os\nimport requests\n\n"
        "class OrderService:\n"
        "    def run(self, order_id: str) -> None:\n"
        "        pass\n",
        encoding="utf-8",
    )
    (tmp_path / "broken.py").write_text(
        "def broken(:\n    return 1\n",
        encoding="utf-8",
    )
    (tmp_path / "main.py").write_text(
        "from helper import OrderService\n\n"
        "def greet(user: str) -> str:\n"
        "    return f'hello {user}'\n",
        encoding="utf-8",
    )

    output = parse_project_workspace(tmp_path)
    assert len(output.python_files) == 3
    assert output.parsed_successfully == 2
    assert output.syntax_error_files == 1

    syntax_findings = [f for f in output.findings if f.category == "Syntax"]
    assert len(syntax_findings) == 1
    assert syntax_findings[0].file_path == "broken.py"
    assert syntax_findings[0].line_number == 1
    assert syntax_findings[0].severity == "Critical"

    # Incomplete pass function detected
    placeholder_findings = [f for f in output.findings if f.rule_id == "AST-PLACEHOLDER-FUNC"]
    assert len(placeholder_findings) == 1
    assert "OrderService.run" in placeholder_findings[0].title

    # Dependencies classified into internal, stdlib, external, and declared
    dep_map = {(d.name, d.category) for d in output.dependencies}
    assert ("os", "stdlib") in dep_map
    assert ("requests", "external") in dep_map
    assert ("helper", "internal") in dep_map
    assert ("httpx", "declared") in dep_map
    assert ("fastapi", "declared") in dep_map


def test_duplicate_function_and_complexity_detection(tmp_path: Path):
    (tmp_path / "mod_a.py").write_text(
        "def calc_a(qty: int, price: float) -> float:\n"
        "    total = qty * price\n"
        "    if total < 0:\n"
        "        return 0.0\n"
        "    return round(total, 2)\n",
        encoding="utf-8",
    )
    (tmp_path / "mod_b.py").write_text(
        "def calc_b(count: int, cost: float) -> float:\n"
        "    amount = count * cost\n"
        "    if amount < 0:\n"
        "        return 0.0\n"
        "    return round(amount, 2)\n",
        encoding="utf-8",
    )

    output = parse_project_workspace(tmp_path)
    measured, heuristic, q_findings = evaluate_code_quality(output)

    assert measured.total_functions == 2
    assert heuristic.duplicate_function_groups_count == 1
    dup_findings = [f for f in q_findings if f.category == "Duplication"]
    assert len(dup_findings) == 2
    assert all(f.rule_id == "QUAL-DUPLICATE-AST" for f in dup_findings)


def test_ruff_and_bandit_severity_normalization():
    assert normalize_ruff_severity("E999") == "Critical"
    assert normalize_ruff_severity("F821") == "High"
    assert normalize_ruff_severity("F401") == "Medium"
    assert normalize_ruff_severity("E501") == "Low"

    assert normalize_bandit_severity("MEDIUM", "HIGH", "B301") == "Critical"
    assert normalize_bandit_severity("HIGH", "HIGH", "B105") == "High"
    assert normalize_bandit_severity("MEDIUM", "MEDIUM", "B113") == "Medium"
    assert normalize_bandit_severity("LOW", "HIGH", "B101") == "Low"


def test_end_to_end_demo_analysis_and_sqlite_persistence(test_client):
    client, workspaces_dir, SessionLocal = test_client

    demo_resp = client.post("/api/projects/demo")
    assert demo_resp.status_code == 201
    project = demo_resp.json()
    project_id = project["id"]

    # Record original file checksums/contents to prove source files are never modified
    ws_path = workspaces_dir / project_id
    calc_before = (ws_path / "calculator.py").read_text(encoding="utf-8")

    analyze_resp = client.post(f"/api/projects/{project_id}/analyze")
    assert analyze_resp.status_code == 200
    result = analyze_resp.json()
    assert result["status"] == "completed"
    findings = result["findings"]
    assert len(findings) > 0

    tools_present = {f["detected_by"] for f in findings}
    assert "Ruff" in tools_present
    assert "Bandit" in tools_present
    assert "AST" in tools_present
    assert "Quality Engine" in tools_present

    # Verify specific intentional defects are caught
    rules_present = {f["rule_id"] for f in findings}
    assert "F401" in rules_present  # unused imports
    assert "F821" in rules_present  # undefined variable
    assert "AST-PLACEHOLDER-FUNC" in rules_present
    assert "QUAL-DUPLICATE-AST" in rules_present
    assert "B105" in rules_present or "B301" in rules_present

    # Verify original source code was NOT modified
    calc_after = (ws_path / "calculator.py").read_text(encoding="utf-8")
    assert calc_before == calc_after

    # Verify GET findings and GET summary return persisted results
    findings_resp = client.get(f"/api/projects/{project_id}/findings")
    assert findings_resp.status_code == 200
    assert findings_resp.json()["total_findings"] == len(findings)

    summary_resp = client.get(f"/api/projects/{project_id}/summary")
    assert summary_resp.status_code == 200
    summary = summary_resp.json()
    assert summary["measured_metrics"]["total_python_files"] == 7
    assert summary["heuristic_metrics"]["duplicate_function_groups_count"] >= 1
    assert len(summary["dependencies"]) > 0

    # Verify SQLite rows directly
    with SessionLocal() as db:
        db_project = db.get(Project, project_id)
        assert db_project is not None
        assert db_project.status == "analyzed"
        runs = db.query(AnalysisRun).filter_by(project_id=project_id).all()
        assert len(runs) == 1
        db_findings = db.query(Finding).filter_by(project_id=project_id).all()
        assert len(db_findings) == len(findings)


def test_bandit_and_ruff_failures_raise_scanner_error_not_empty_findings(tmp_path: Path, monkeypatch):
    (tmp_path / "sample.py").write_text("x = 1\n", encoding="utf-8")

    # 1. Bandit non-zero failure exit code (e.g. exit=2)
    def fake_bandit_fail(*args, **kwargs):
        return subprocess.CompletedProcess(args=["bandit"], returncode=2, stdout="", stderr="config error")

    monkeypatch.setattr("app.services.security_analysis_service.subprocess.run", fake_bandit_fail)
    with pytest.raises(ScannerExecutionError, match="failure code 2"):
        run_bandit_analysis(tmp_path)

    # 2. Bandit timeout
    def fake_bandit_timeout(*args, **kwargs):
        raise subprocess.TimeoutExpired(cmd="bandit", timeout=30)

    monkeypatch.setattr("app.services.security_analysis_service.subprocess.run", fake_bandit_timeout)
    with pytest.raises(ScannerExecutionError, match="timed out"):
        run_bandit_analysis(tmp_path)

    # 3. Ruff malformed JSON output
    def fake_ruff_bad_json(*args, **kwargs):
        return subprocess.CompletedProcess(args=["ruff"], returncode=1, stdout="not-json", stderr="")

    monkeypatch.setattr("app.services.static_analysis_service.subprocess.run", fake_ruff_bad_json)
    with pytest.raises(ScannerExecutionError, match="parse Ruff JSON"):
        run_ruff_analysis(tmp_path)


def test_scanner_failure_persists_failed_run_and_returns_502(test_client, monkeypatch):
    client, _, SessionLocal = test_client
    demo_resp = client.post("/api/projects/demo")
    assert demo_resp.status_code == 201
    project_id = demo_resp.json()["id"]

    def fake_fail(*args, **kwargs):
        raise ScannerExecutionError("Simulated Bandit binary failure")

    monkeypatch.setattr("app.services.analysis_service.run_bandit_analysis", fake_fail)

    analyze_resp = client.post(f"/api/projects/{project_id}/analyze")
    assert analyze_resp.status_code == 502
    assert "Simulated Bandit binary failure" in analyze_resp.json()["detail"]

    with SessionLocal() as db:
        proj = db.get(Project, project_id)
        assert proj is not None
        assert proj.status == "analysis_failed"
        run = db.query(AnalysisRun).filter_by(project_id=project_id).one()
        assert run.status == "failed"
