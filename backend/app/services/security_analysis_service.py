"""Bandit security analysis integration and finding normalization.

Runs Bandit with trusted backend configuration flags, a writable local
stevedore cache directory, and explicit failure propagation so scanner
errors are never misreported as zero findings.
"""

import json
import os
import subprocess
import sys
import uuid
from pathlib import Path

from app.config import settings
from app.schemas.schemas import FindingResponse, SeverityLevel
from app.services.exceptions import ScannerExecutionError

_CRITICAL_RULE_IDS = {
    "B102",  # exec_used
    "B301",  # pickle
    "B307",  # eval
    "B506",  # yaml_load
    "B602",  # subprocess_popen_with_shell_equals_true
    "B605",  # start_process_with_a_shell
    "B608",  # hardcoded_sql_expressions
}

_TRUSTED_BANDIT_INI = Path(__file__).resolve().parent.parent / "trusted_bandit.ini"


def normalize_bandit_severity(
    issue_severity: str,
    issue_confidence: str,
    test_id: str,
) -> SeverityLevel:
    """Documented severity mapping for Bandit security findings."""
    sev = (issue_severity or "LOW").upper()
    conf = (issue_confidence or "LOW").upper()

    if test_id in _CRITICAL_RULE_IDS and sev in {"HIGH", "MEDIUM"}:
        return "Critical" if conf in {"HIGH", "MEDIUM"} else "High"
    if sev == "HIGH":
        return "High"
    if sev == "MEDIUM":
        return "Medium"
    if sev == "LOW":
        return "Low"
    return "Info"


def _normalize_rel_path(workspace_root: Path, filename: str) -> str:
    raw = Path(filename)
    root_resolved = workspace_root.resolve()
    try:
        if raw.is_absolute():
            return raw.resolve().relative_to(root_resolved).as_posix()
        return (root_resolved / raw).resolve().relative_to(root_resolved).as_posix()
    except ValueError:
        return filename.replace("\\", "/").lstrip("./")


def _bandit_env() -> dict[str, str]:
    """Build subprocess environment with an isolated writable stevedore cache."""
    cache_dir = (settings.workspaces_path.parent / "data" / ".stevedore_cache").resolve()
    cache_dir.mkdir(parents=True, exist_ok=True)
    return {
        **os.environ,
        "LOCALAPPDATA": str(cache_dir),
        "XDG_CACHE_HOME": str(cache_dir),
        "PYTHONUTF8": "1",
    }


def run_bandit_analysis(workspace_root: Path) -> tuple[list[FindingResponse], list[str]]:
    """Execute Bandit security scan against workspace_root and normalize findings.

    Bandit exits 0 when no issues are found, 1 when issues are found, and >1 on
    configuration/runtime failure. Any failure raises ScannerExecutionError.
    """
    logs: list[str] = []
    cmd = [
        sys.executable,
        "-m",
        "bandit",
        "-r",
        ".",
        "-f",
        "json",
        "--quiet",
        "-x",
        ".git,.venv,venv,env,__pycache__,.pytest_cache,.ruff_cache,node_modules",
    ]
    if _TRUSTED_BANDIT_INI.exists():
        cmd.extend(["--ini", str(_TRUSTED_BANDIT_INI)])

    try:
        completed = subprocess.run(
            cmd,
            cwd=str(workspace_root.resolve()),
            capture_output=True,
            text=True,
            stdin=subprocess.DEVNULL,
            timeout=settings.analyzer_timeout_seconds,
            shell=False,
            env=_bandit_env(),
        )
    except subprocess.TimeoutExpired as exc:
        raise ScannerExecutionError(
            f"Bandit security scan timed out after {settings.analyzer_timeout_seconds}s."
        ) from exc
    except OSError as exc:
        raise ScannerExecutionError(f"Failed to execute Bandit CLI: {exc}") from exc

    if completed.returncode not in (0, 1):
        detail = (completed.stderr or completed.stdout or "Unknown Bandit error").strip()
        raise ScannerExecutionError(
            f"Bandit exited with failure code {completed.returncode}: {detail}"
        )

    stdout = (completed.stdout or "").strip()
    if not stdout:
        detail = (completed.stderr or "Empty stdout returned from Bandit").strip()
        raise ScannerExecutionError(
            f"Bandit produced no JSON output (exit={completed.returncode}): {detail}"
        )

    try:
        payload = json.loads(stdout)
    except json.JSONDecodeError as exc:
        raise ScannerExecutionError(f"Failed to parse Bandit JSON output: {exc}") from exc

    scan_errors = payload.get("errors") or []
    if scan_errors:
        logs.append(f"Bandit reported {len(scan_errors)} file scan warning(s): {scan_errors}")

    results = payload.get("results") or []
    findings: list[FindingResponse] = []

    for item in results:
        if not isinstance(item, dict):
            continue
        test_id = str(item.get("test_id") or "BANDIT")
        test_name = str(item.get("test_name") or "security_issue")
        issue_sev = str(item.get("issue_severity") or "LOW")
        issue_conf = str(item.get("issue_confidence") or "LOW")
        issue_text = str(item.get("issue_text") or "Potential security weakness detected.")
        line_num = int(item.get("line_number") or 1)
        line_range = item.get("line_range") or []
        end_line = int(max(line_range)) if line_range else line_num
        more_info = str(item.get("more_info") or "").strip()
        rel_path = _normalize_rel_path(workspace_root, str(item.get("filename") or ""))

        severity = normalize_bandit_severity(issue_sev, issue_conf, test_id)
        recommendation = (
            f"Review and remediate Bandit rule {test_id} ({test_name})."
            + (f" Reference: {more_info}" if more_info else "")
        )

        findings.append(
            FindingResponse(
                id=str(uuid.uuid4()),
                file_path=rel_path,
                line_number=line_num,
                end_line=end_line,
                category="Security",
                severity=severity,
                rule_id=test_id,
                title=f"[{test_id}] {test_name.replace('_', ' ').title()}",
                description=f"{issue_text} (Bandit severity: {issue_sev}, confidence: {issue_conf}).",
                recommendation=recommendation,
                detected_by="Bandit",
                status="Open",
            )
        )

    logs.append(
        f"Bandit (exit={completed.returncode}) completed and produced {len(findings)} finding(s)."
    )
    return findings, logs
