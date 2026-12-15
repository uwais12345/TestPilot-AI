# TestPilot AI — Phase 1 Completion Report

**Project:** TestPilot AI (Self-Learning AI System for Intelligent Software Testing and Bug Detection)  
**Phase:** 1 of 4 — Foundation and Static Code Analysis  
**Supported Language:** Python  
**Development Environment:** Windows (Python 3.12.10, Node.js v26.13.1, npm 11.20.0, Git 2.56.1)

---

## 1. Implemented Features

### Module 1: Project Setup & Configuration
- Separate `backend/` (FastAPI + SQLAlchemy + SQLite + Pydantic v2) and `frontend/` (React + Vite + TypeScript + Tailwind CSS) workspaces.
- Environment-driven configuration in `backend/app/config.py` with `.env.example` and `.gitignore` excluding `.venv`, `node_modules`, `.env`, SQLite files, and runtime `workspaces/`.
- Restricted development CORS (`http://localhost:5173`, `http://127.0.0.1:5173`) bound to `127.0.0.1`.

### Module 2: Security-Hardened Project Ingestion
- **ZIP Archive Upload (`POST /api/projects/upload`):** Rejects non-`.zip` files, empty files, oversized uploads (`> 10 MB`), excessive entries (`> 500`), POSIX symbolic links (`S_IFLNK`), path traversal (`..`), absolute/drive-qualified paths, and ZIP bombs (compression ratio `> 100` and streamed byte count `> 25 MB`).
- **Public GitHub Import (`POST /api/projects/import`):** Strictly validates `https://github.com/<owner>/<repo>` URLs (rejects `http://`, `file://`, SSH/local paths, embedded credentials, non-GitHub hosts, queries/fragments). Clones with `shell=False`, `--depth 1`, `--no-tags`, `GIT_TERMINAL_PROMPT=0`, and disables symlinks, submodules, LFS filters, and repository hooks (`core.hooksPath=nul`).
- **Demo Project Loader (`POST /api/projects/demo`):** Copies `demo_project/` (*Buggy Store*) into a fresh UUID-isolated workspace directory.
- **File Explorer & Safe Source Reader:** Filters `.git`, `.venv`, `__pycache__`, cache directories, and binary files; validates every relative path against workspace boundaries and rejects symlinks.

### Module 3: AST Source Code Parser & Dependency Discovery
- Recursively discovers `.py` files without executing or importing them.
- Parses via `ast.parse` to extract functions, async functions, classes, arguments, start/end line numbers, and imports.
- Classifies dependencies into `internal`, `stdlib` (`sys.stdlib_module_names`), `external`, and `declared` (safely parsed from `requirements.txt` and `pyproject.toml` via `tomllib`).
- Detects incomplete placeholder functions (`pass`, `...`, `raise NotImplementedError`) as `AST-PLACEHOLDER-FUNC`.
- Catches `SyntaxError` with exact file path and line number (`AST-SYNTAX-ERROR`) and continues parsing remaining files.

### Module 4: Static & Security Analysis Engines
- **Ruff (`backend/app/services/static_analysis_service.py`):** Runs `ruff check --isolated --no-fix --no-cache --output-format json --select E,F,W,B,SIM` so untrusted repo configs are ignored and source files are never modified.
- **Bandit (`backend/app/services/security_analysis_service.py`):** Runs `bandit -r . -f json --quiet --ini backend/app/trusted_bandit.ini` using an isolated writable `LOCALAPPDATA` stevedore cache directory (`backend/data/.stevedore_cache`) and `stdin=DEVNULL`.
- **Failure Isolation:** Both scanners distinguish clean/finding exits (`0`/`1`) from execution failures (`TimeoutExpired`, `OSError`, exit codes `> 1`, malformed JSON) via `ScannerExecutionError`, persisting a `failed` run and returning HTTP `502` rather than silently reporting `0` findings.
- **Unified Schema & Severity Mapping:** Normalizes all findings from `AST`, `Ruff`, `Bandit`, and `Quality Engine` into `Critical`, `High`, `Medium`, `Low`, or `Info`.

### Module 5: Code Quality & Maintainability Engine
- **Measured Metrics:** Exact counts of Python files, parsed vs syntax-error files, total/code/blank-or-comment LOC, functions, and classes.
- **Heuristic Estimates (Documented Thresholds):**
  - Long functions (`> 40` lines) -> `QUAL-LONG-FUNC`
  - Deep nesting (`>= 4` control-flow blocks) -> `QUAL-DEEP-NESTING`
  - Estimated cyclomatic complexity (`>= 10`; base `1` + branch/loop/except/comprehension/assert/boolop rules) -> `QUAL-HIGH-COMPLEXITY`
  - Duplicate function implementations via normalized AST SHA-256 hashing (ignoring parameter/local variable names and docstrings) -> `QUAL-DUPLICATE-AST`
- Explicitly avoids arbitrary quality scores and never fabricates test coverage percentages in Phase 1.

### Module 6: SQLite Persistence & Developer Workspace UI
- SQLAlchemy ORM tables (`projects`, `analysis_runs`, `findings`) automatically created on startup, designed with `run_type` and `metadata_json` for Phases 2–4.
- Dark charcoal + indigo React TypeScript developer workspace with Top Bar (including disabled/labeled Phase 2–4 buttons), File Explorer & Dependencies sidebar, Python syntax-highlighted Code Viewer with defect line highlighting, Detected Issues inspector with severity/category filters, and collapsible Bottom Panel (Code Quality Metrics, Static Analysis Summary, Analysis Logs).

### Demo Project: *Buggy Store* (`demo_project/`)
- Contains `calculator.py`, `orders.py`, `validation.py`, `config.py`, `utils.py`, `tests/test_calculator.py`, `tests/test_orders.py`, `requirements.txt`, and `README.md`.
- Includes all 10 intentional defects; Phase 1 detects static, security, placeholder, duplication, and complexity defects without executing `demo_project/tests/`.

---

## 2. Generated Folder Structure

```text
shortfundly_Task/
├── .env.example
├── .gitignore
├── README.md
├── backend/
│   ├── requirements.txt
│   ├── app/
│   │   ├── __init__.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── main.py
│   │   ├── trusted_bandit.ini
│   │   ├── models/
│   │   │   ├── __init__.py
│   │   │   └── entities.py
│   │   ├── routes/
│   │   │   ├── __init__.py
│   │   │   └── api.py
│   │   ├── schemas/
│   │   │   ├── __init__.py
│   │   │   └── schemas.py
│   │   ├── services/
│   │   │   ├── __init__.py
│   │   │   ├── analysis_service.py
│   │   │   ├── exceptions.py
│   │   │   ├── parser_service.py
│   │   │   ├── project_service.py
│   │   │   ├── quality_service.py
│   │   │   ├── security_analysis_service.py
│   │   │   └── static_analysis_service.py
│   │   └── utils/
│   │       ├── __init__.py
│   │       └── path_safety.py
│   └── tests/
│       ├── conftest.py
│       ├── test_analysis_and_persistence.py
│       └── test_ingestion_security.py
├── demo_project/
│   ├── README.md
│   ├── calculator.py
│   ├── config.py
│   ├── orders.py
│   ├── requirements.txt
│   ├── utils.py
│   ├── validation.py
│   └── tests/
│       ├── test_calculator.py
│       └── test_orders.py
├── docs/
│   └── PHASE_1_REPORT.md
└── frontend/
    ├── index.html
    ├── package.json
    ├── package-lock.json
    ├── postcss.config.js
    ├── tailwind.config.js
    ├── tsconfig.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── index.css
        ├── main.tsx
        ├── vite-env.d.ts
        ├── components/
        │   ├── BottomPanel.tsx
        │   ├── CodeViewerPanel.tsx
        │   ├── FileExplorerPanel.tsx
        │   ├── ImportModal.tsx
        │   ├── IssuesPanel.tsx
        │   └── TopBar.tsx
        ├── hooks/
        │   └── useWorkspace.ts
        ├── services/
        │   └── api.ts
        ├── types/
        │   └── api.ts
        └── utils/
            └── severity.ts
```

---

## 3. Installed Dependencies & Versions

### Backend (`backend/.venv`, Python 3.12.10)
| Package | Version |
| --- | --- |
| `fastapi` | `0.115.6` |
| `uvicorn` | `0.34.0` |
| `sqlalchemy` | `2.0.36` |
| `pydantic` | `2.10.4` |
| `pydantic-settings` | `2.7.1` |
| `python-multipart` | `0.0.20` |
| `ruff` | `0.8.4` |
| `bandit` | `1.8.0` |
| `pytest` | `8.3.4` |
| `httpx` | `0.28.1` |
| `PyYAML` | `6.0.5` |
| `starlette` | `0.41.3` |

### Frontend (`frontend/package.json`)
| Package | Installed Version |
| --- | --- |
| `react` | `18.3.1` |
| `react-dom` | `18.3.1` |
| `lucide-react` | `0.468.0` |
| `vite` | `6.4.6` |
| `typescript` | `5.9.3` |
| `tailwindcss` | `3.4.19` |
| `postcss` | `8.5.35` |
| `autoprefixer` | `10.7.1` |

---

## 4. Available API Endpoints

- `GET /api/health`
- `POST /api/projects/upload`
- `POST /api/projects/import`
- `POST /api/projects/demo`
- `GET /api/projects`
- `GET /api/projects/{project_id}/files`
- `GET /api/projects/{project_id}/source?path=...`
- `POST /api/projects/{project_id}/analyze`
- `GET /api/projects/{project_id}/findings`
- `GET /api/projects/{project_id}/summary`

---

## 5. Actual Verification Results

### Backend Test Suite (`pytest backend\tests -v`)
- **Result:** **12 passed, 0 failed, 0 skipped** in **1.79s**.
- Covered scenarios:
  - Health endpoint check
  - Valid ZIP ingestion and filtered file tree (`.pyc`, `__pycache__`, binary files ignored)
  - Rejection of ZIP path traversal, Windows drive paths, symlink entries, and ZIP bombs
  - GitHub HTTPS URL validation (rejecting `http://`, `file://`, SSH, embedded credentials, non-GitHub domains, query strings, local paths)
  - Source reader path traversal prevention
  - AST parsing (functions, classes, args, stdlib/internal/external/`requirements.txt`/`pyproject.toml` dependencies, `pass` placeholders, `SyntaxError` reporting without aborting remaining files)
  - AST-normalized duplicate function detection
  - Ruff & Bandit severity normalization
  - End-to-end Buggy Store analysis & SQLite persistence (including verifying unmodified source files)
  - Scanner failure propagation (`ScannerExecutionError` -> HTTP `502` and `failed` DB run status)

### Bandit Timeout Diagnosis & Fix
- **Root Cause Observed:** Running `bandit` inside the sandbox hung at `stevedore\_cache.py:149` (`NamedTemporaryFile` in `_write_cache_file`), because `stevedore` defaults to `%LOCALAPPDATA%\Python Entry Points` outside the workspace sandbox.
- **Fix Applied:** `security_analysis_service.py` now sets `LOCALAPPDATA` and `XDG_CACHE_HOME` to a writable local cache folder (`backend/data/.stevedore_cache`), passes `stdin=subprocess.DEVNULL`, validates exit codes (`0` clean, `1` findings, `>1` error), and raises `ScannerExecutionError` on timeouts or invalid output. Post-fix Bandit CLI execution completed in **1.29s** (exit code `1` on `demo_project`).

### Frontend Production Build (`npm run build` in `frontend/`)
- **Result:** **Passed** (`tsc -b && vite build`, `1586 modules transformed`, built in **3.69s**).

### Live Server & API + SQLite Integration Verification
Verified against live running FastAPI (`http://127.0.0.1:8000`) and Vite (`http://127.0.0.1:5173`):
- **Frontend HTTP Check:** `200 OK` (`TestPilot AI` title present).
- **Backend Health:** `200 OK` (`{"status":"ok","service":"TestPilot AI","phase":"1","phase_name":"Foundation and Static Code Analysis"}`).
- **Buggy Store Demo Analysis:**
  - **29 total findings** (`Critical: 2`, `High: 2`, `Medium: 8`, `Low: 17`, `Info: 0`)
  - **By Tool:** `AST: 2`, `Ruff: 11`, `Bandit: 11`, `Quality Engine: 5`
  - **By Category:** `Syntax: 0`, `Security: 11`, `Static Analysis: 11`, `Duplication: 2`, `Maintainability: 5`
  - **Measured Metrics:** `7` Python files, `7` parsed successfully, `0` syntax errors, `205` total lines (`148` code, `57` blank/comment), `19` functions, `0` classes
  - **Heuristic Metrics:** `1` long function, `1` deeply nested function, `1` high-complexity function, `1` duplicate function group (`2` occurrences), `2` placeholder functions
  - **Dependencies Discovered:** `13` entries across `internal`, `stdlib`, `external`, and `declared`
  - **Source File Integrity:** SHA-256 checksums of `demo_project/` and its isolated workspace copy verified identical before and after analysis.
- **ZIP Upload Live Test (`live_zip_test.zip`):** Imported (`201 Created`) and analyzed (`200 OK`, `1` Ruff `F401` finding).
- **Public GitHub Import Live Test (`https://github.com/kennethreitz/samplemod`):** Cloned (`201 Created`, `18` total files, `9` Python files) and analyzed (`200 OK`, `9` findings).
- **SQLite Persistence (`backend/data/testpilot.db`):** Confirmed persisted rows (`projects=7`, `analysis_runs=6`, `findings=78` across verification runs).

---

## 6. Known Limitations & Pending Issues

1. **Automated Chrome DevTools Browser UI Verification Blocked:**
   - Attempts to drive Google Chrome via the browser automation subagent failed because `C:\Users\Mohamed Uwais\AppData\Local\Google\Chrome\User Data\DevToolsActivePort` does not exist on this host (Chrome remote debugging is not enabled at `chrome://inspect/#remote-debugging`).
   - **Impact:** Live HTTP serving of the frontend (`200 OK`), TypeScript compilation, Vite bundling, and all backend API/SQLite flows are verified; interactive DOM clicking in Chrome remains to be visually confirmed by opening `http://127.0.0.1:5173/` or enabling Chrome remote debugging.
2. **Phase 1 Scope Boundaries:**
   - AI bug reasoning/test generation (Phase 2), sandboxed Pytest & Coverage.py execution (Phase 3), and self-learning feedback (Phase 4) are intentionally unimplemented and disabled in the UI.
   - Analysis runs execute synchronously in the request lifecycle with SQLite single-writer semantics (suitable for local Phase 1 development, not multi-tenant production concurrency).
   - No runtime code execution occurs, so runtime/logic defects in *Buggy Store* (incorrect discount subtraction formula, empty-list division by zero, missing negative quantity validation, and failing tests) await Phase 2/3.

---

## 7. Exact Windows Startup Commands

### Terminal 1 — FastAPI Backend (`http://127.0.0.1:8000`)
```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### Terminal 2 — React Vite Frontend (`http://127.0.0.1:5173`)
```powershell
Set-Location frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

---

## 8. Company Requirement Coverage

| Requirement ID | Description | Phase 1 Coverage |
| --- | --- | --- |
| **1** | Accept source code repositories or uploaded project files | Implemented via ZIP upload, public `https://github.com` shallow clone, and *Buggy Store* demo loader with isolated workspaces. |
| **2** | Parse source code and identify dependencies | Implemented via `ast.parse` symbol/import extraction, `stdlib`/`internal`/`external` classification, and `requirements.txt`/`pyproject.toml` parsing. |
| **3** | Implement static code analysis | Implemented via Ruff + Bandit + AST syntax/placeholder checks normalized into a unified SQLite-persisted defect schema. |
| **8** | Identify code duplication and maintainability issues | Implemented via normalized AST SHA-256 duplicate detection, cyclomatic complexity estimation, nesting depth, and function length heuristics. |

---

## 9. Readiness for Phase 2

**Ready for Phase 2 (subject to optional manual Chrome visual check at `http://127.0.0.1:5173/`):**  
All Phase 1 backend services, security controls, SQLite schemas (`analysis_runs.run_type`, `findings.metadata_json`), REST endpoints, static/security/quality analyzers, passing test suite (`12/12`), passing frontend production build, and live API integration are in place without executing or modifying untrusted code. Phase 2 can plug directly into `Project`, `AnalysisRun`, `Finding`, and `ParsedSymbol` outputs to generate AI defect explanations and Pytest test cases via Groq API.
