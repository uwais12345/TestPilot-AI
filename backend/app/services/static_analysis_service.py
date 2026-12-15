"""Ruff static code analysis integration and finding normalization.

Runs Ruff in isolated mode with no auto-fixing and no cache writes so
untrusted project configurations cannot influence execution and original
source files remain unmodified.
"""

import json
import subprocess
import sys
import uuid
from pathlib import Path

from app.config import settings
from app.schemas.schemas import FindingResponse, SeverityLevel
from app.services.exceptions import ScannerExecutionError

_HIGH_RULES = {"F821", "F822", "F823", "F831", "B006", "B008", "B012", "B015", "B018"}
_MEDIUM_PREFIXES = ("F", "B")

_RUFF_RECOMMENDATIONS = {
    "F401": "Remove the unused import or reference it where needed.",
    "F821": "Define the variable or import the missing symbol before referencing it.",
    "F841": "Remove the unused local variable or use it in the surrounding logic.",
    "B006": "Avoid mutable default arguments; default to None and initialize inside the function.",
}


def normalize_ruff_severity(code: str) -> SeverityLevel:
    """Documented severity mapping for Ruff diagnostic codes."""
    if code == "E999":
        return "Critical"
    if code in _HIGH_RULES:
        return "High"
    if code.startswith(_MEDIUM_PREFIXES):
        return "Medium"
    if code.startswith(("E", "W", "SIM", "UP")):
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


def run_ruff_analysis(workspace_root: Path) -> tuple[list[FindingResponse], list[str]]:
    """Execute Ruff against workspace_root and return normalized findings + log messages."""
    logs: list[str] = []
    cmd = [
        sys.executable,
        "-m",
        "ruff",
        "check",
        "--isolated",
        "--no-fix",
        "--no-cache",
        "--output-format",
        "json",
        "--select",
        "E,F,W,B,SIM",
        "--exclude",
        ".git,.venv,venv,env,__pycache__,.pytest_cache,.ruff_cache,.mypy_cache,node_modules",
        ".",
    ]

    try:
        completed = subprocess.run(
            cmd,
            cwd=str(workspace_root.resolve()),
            capture_output=True,
            text=True,
            stdin=subprocess.DEVNULL,
            timeout=settings.analyzer_timeout_seconds,
            shell=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise ScannerExecutionError(
            f"Ruff static analysis timed out after {settings.analyzer_timeout_seconds}s."
        ) from exc
    except OSError as exc:
        raise ScannerExecutionError(f"Failed to execute Ruff CLI: {exc}") from exc

    if completed.returncode not in (0, 1):
        err = (completed.stderr or completed.stdout or "Unknown Ruff error").strip()
        raise ScannerExecutionError(f"Ruff exited with failure code {completed.returncode}: {err}")

    stdout = (completed.stdout or "").strip()
    if not stdout:
        if completed.returncode == 0:
            logs.append("Ruff (exit=0) completed with 0 diagnostics.")
            return [], logs
        err = (completed.stderr or "Empty stdout returned from Ruff").strip()
        raise ScannerExecutionError(f"Ruff produced no JSON output: {err}")

    try:
        diagnostics = json.loads(stdout)
    except json.JSONDecodeError as exc:
        raise ScannerExecutionError(f"Failed to parse Ruff JSON output: {exc}") from exc

    findings: list[FindingResponse] = []
    for item in diagnostics:
        if not isinstance(item, dict):
            continue
        code = str(item.get("code") or "RUFF")
        # Syntax errors are already captured cleanly by the AST parser
        if code == "E999":
            continue

        loc = item.get("location") or {}
        end_loc = item.get("end_location") or {}
        line_num = int(loc.get("row") or 1)
        end_line = int(end_loc.get("row") or line_num)
        rel_path = _normalize_rel_path(workspace_root, str(item.get("filename") or ""))
        message = str(item.get("message") or "Static analysis issue detected by Ruff.")
        severity = normalize_ruff_severity(code)
        recommendation = _RUFF_RECOMMENDATIONS.get(
            code,
            f"Resolve Ruff rule {code} by refactoring the flagged code construct.",
        )

        findings.append(
            FindingResponse(
                id=str(uuid.uuid4()),
                file_path=rel_path,
                line_number=line_num,
                end_line=end_line,
                category="Static Analysis",
                severity=severity,
                rule_id=code,
                title=f"[{code}] {message[:120]}",
                description=message,
                recommendation=recommendation,
                detected_by="Ruff",
                status="Open",
            )
        )

    logs.append(
        f"Ruff (exit={completed.returncode}) completed and produced {len(findings)} finding(s)."
    )
    return findings, logs
