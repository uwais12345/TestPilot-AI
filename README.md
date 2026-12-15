# TestPilot AI — Self-Learning AI System for Intelligent Software Testing and Bug Detection

**TestPilot AI** is a full-stack, security-conscious software quality assurance platform built for Python codebases (Shortfundly Private Limited AI Engineer assessment). It combines AST parsing, Ruff static analysis, Bandit security scanning, Groq LLM defect reasoning, automated Pytest generation, isolated Docker test execution with Coverage.py, sandboxed fix verification, persistent TF-IDF self-learning memory, and consolidated quality reporting.

---

## Problem Statement
Manual code review and static linters alone miss semantic/business-logic bugs, while running untrusted code or AI-generated tests directly on a developer workstation introduces security risks. TestPilot AI bridges static analysis, LLM reasoning, and isolated runtime verification without executing untrusted code on the host or silently mutating original source files.

---

## Key Features
- **Security-Hardened Ingestion:** `.zip` upload (symlink, path traversal, and ZIP-bomb protection), public `https://github.com` shallow clone (`shell=False`, hooks & submodules disabled), and built-in *Buggy Store* demo project.
- **AST & Dependency Analysis:** Parses Python files via `ast.parse` without execution, classifies `internal`/`stdlib`/`external`/`declared` (`requirements.txt`, `pyproject.toml`) dependencies, isolates syntax errors, and flags placeholder stubs.
- **Static, Security & Quality Analysis:** Runs Ruff (`--isolated --no-fix`) and Bandit (trusted INI, isolated cache) with strict `ScannerExecutionError` handling, plus cyclomatic complexity, nesting depth, and normalized AST SHA-256 duplicate detection.
- **Groq AI Defect Reasoning & Behaviour-Driven Pytest Generation:** Uses `openai/gpt-oss-120b` (fallback `openai/gpt-oss-20b`) with explicit `source_sharing_consent` (`HTTP 403` otherwise) across AI analysis, Pytest generation, and runtime debugging; Pydantic JSON validation; secret redaction (`gsk_`, `ghp_`, `AKIA`, Bearer JWT); HTTP `429` `Retry-After` bounded backoff (max 3 retries); per-model `8,000` TPM tracking; prompt-injection delimiters; and AST symbol/duplicate validation.
- **Smart Analysis Pipeline (`Run Complete Analysis`):** Orchestrates validation, AST parsing, static analysis, consent-gated Groq reasoning, test generation, permission-gated Docker execution, failure debugging, and consolidated reporting with real stage telemetry and failed-stage retry.
- **Isolated Docker Test Execution & Coverage:** Ephemeral Linux container (`testpilot-runner:py312`, `--network none`, `512m` RAM, `1` CPU, `pids-limit 64`, `--read-only`, `--cap-drop ALL`, `UID 10001`) requiring explicit user permission, producing JUnit XML outcomes and measured source coverage (tests excluded).
- **AI Debugging & Temporary Sandbox Fix Verification:** Batches failed tests into compact source-trimmed contexts, requires separate approval (`HTTP 403` otherwise) to test unified diffs **only** inside a fresh temporary sandbox copy, persists `fix_verifications` for UI reload, tracks test identities (`newly_passing`, `unchanged_passing`, `still_failing`, `regressed`), and verifies SHA-256 integrity of original workspace files.
- **Persistent Self-Learning Memory:** Dedented AST-normalized fingerprinting with category isolation (`Arithmetic Error`, `Input Validation`, `Off-by-One Error`, etc.) and `scikit-learn` TF-IDF cosine similarity (`threshold=0.12`, `top_k=3`, enriched with Python AST structural cues across file/function chunks) over SQLite-persisted verified patterns to surface advisory hints in both AI Analysis and Debugging (excluding rejected and regressive corrections; Groq weights are never retrained).
- **Consolidated Quality Report & Export:** Aggregates persisted SQLite records (keeping baseline suite results distinct from temporary corrected sandbox runs) into a 17-section structured report with Markdown, JSON, and white-background Print/PDF export.

---

## Technology Stack
- **Frontend:** React 18, Vite 6, TypeScript, Tailwind CSS, Lucide Icons
- **Backend:** Python 3.12, FastAPI, SQLAlchemy 2.0, Pydantic v2, SQLite
- **Analyzers & Testing:** Python `ast`, Ruff `0.8.4`, Bandit `1.8.0`, Pytest `8.3.4`, `pytest-cov` `6.0.0`, Coverage `7.6.10`
- **AI & Retrieval:** Groq API (`openai/gpt-oss-120b` / `openai/gpt-oss-20b`), `scikit-learn` `1.6.1` TF-IDF cosine similarity
- **Sandbox Execution:** Docker Engine (Linux containers on Windows Docker Desktop / WSL 2)

---

## System Architecture
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for pipeline diagrams and component details.

```text
shortfundly_Task/
├── backend/
│   ├── app/
│   │   ├── main.py, config.py, database.py, trusted_bandit.ini
│   │   ├── models/entities.py
│   │   ├── schemas/schemas.py
│   │   ├── routes/api.py
│   │   ├── services/ (project, parser, static, security, quality, analysis,
│   │   │              groq_client, ai_analysis, test_generation,
│   │   │              test_execution, test_result, debugging,
│   │   │              fix_verification, learning, report, exceptions)
│   │   └── utils/path_safety.py
│   ├── docker/Dockerfile.runner
│   ├── tests/
│   └── requirements.txt
├── frontend/src/
├── demo_project/          # "Buggy Store" intentionally defective sample app
├── docs/                  # PHASE_1..4_REPORT.md, ARCHITECTURE.md, FINAL_QUALITY_REPORT.md, screenshots/
├── .env.example
├── .gitignore
├── LEARNING_MEMORY_AUDIT_REPORT.md
├── UI_UX_AUDIT_REPORT.md
└── README.md
```

---

## Prerequisites & Windows Installation

### Prerequisites
- **Python 3.12+**
- **Node.js 20+** and **npm**
- **Git**
- **Docker Desktop** (Linux containers / WSL 2 enabled)
- **Groq API Key** (free or paid tier from Groq Console)

### 1. Clone & Configure Environment
```powershell
git clone https://github.com/uwais12345/TestPilot-AI.git
Set-Location TestPilot-AI
Copy-Item .env.example backend\.env
```
Edit `backend\.env` and set your key (never commit `backend\.env`):
```dotenv
GROQ_API_KEY=your_groq_api_key_here
GROQ_MODEL=openai/gpt-oss-120b
GROQ_FALLBACK_MODEL=openai/gpt-oss-20b
GROQ_TIMEOUT_SECONDS=60
```

### 2. Backend Setup
```powershell
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

### 3. Build the Isolated Docker Test Runner Image
```powershell
docker build -t testpilot-runner:py312 -f backend\docker\Dockerfile.runner backend\docker
```

### 4. Frontend Setup
```powershell
Set-Location frontend
npm install
Set-Location ..
```

---

## Startup Commands (Windows PowerShell)

**Terminal 1 — FastAPI Backend (`http://127.0.0.1:8000`):**
```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Terminal 2 — React Vite Frontend (`http://127.0.0.1:5173`):**
```powershell
Set-Location frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173` in Chrome. Follow [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md) for the complete walkthrough.

---

## Testing Commands
```powershell
# Backend application tests (trusted suite)
backend\.venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend TypeScript check & production build
Set-Location frontend
npm run build
```

---

## API Endpoint Summary
| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Backend health and release phase |
| `GET` | `/api/ai/status` | Groq connectivity & model availability (sanitized) |
| `GET` | `/api/runner/status` | Docker Engine & `testpilot-runner:py312` readiness |
| `POST` | `/api/projects/upload` | Safe Python `.zip` project upload |
| `POST` | `/api/projects/import` | Shallow public `https://github.com` clone |
| `POST` | `/api/projects/demo` | Load isolated *Buggy Store* demo copy |
| `GET` | `/api/projects` | List imported projects |
| `GET` | `/api/projects/{id}/files` | Filtered workspace file tree |
| `GET` | `/api/projects/{id}/source?path=...` | Validated relative source reader |
| `POST` | `/api/projects/{id}/analyze` | Run AST, Ruff, Bandit, and Quality Engine |
| `GET` | `/api/projects/{id}/findings` | Persisted Phase 1 static findings |
| `GET` | `/api/projects/{id}/summary` | Metrics, dependencies, and logs |
| `POST` | `/api/projects/{id}/ai-analyze` | Consent-gated Groq AI defect reasoning (`{"source_sharing_consent": true}`) |
| `GET` | `/api/projects/{id}/ai-findings` | Persisted AI findings & retrieved patterns |
| `POST` | `/api/projects/{id}/tests/generate` | Consent-gated AST-validated Pytest generation (`{"source_sharing_consent": true}`) |
| `GET` | `/api/projects/{id}/tests` | List generated Pytest suites |
| `POST` | `/api/projects/{id}/tests/run` | Permission-gated Docker test execution |
| `GET` | `/api/projects/{id}/test-runs` | List test execution history |
| `GET` | `/api/test-runs/{run_id}` | Detailed test results and coverage |
| `POST` | `/api/test-runs/{run_id}/debug` | Consent-gated Groq failure debugging |
| `POST` | `/api/projects/{id}/verify-fix` | Approved temporary sandbox patch verification |
| `GET` | `/api/projects/{id}/fix-verifications` | List persisted sandbox verification records |
| `GET` | `/api/learning/patterns` | List persistent verified bug patterns |
| `GET` | `/api/learning/stats` | Learning memory statistics (`?project_id=` optional) |
| `POST` | `/api/learning/{id}/feedback` | Record `accepted` or `rejected` feedback |
| `GET` | `/api/projects/{id}/report` | Consolidated JSON quality report |
| `GET` | `/api/projects/{id}/report/export` | Download Markdown (`?format=markdown`) or JSON report |

---

## Verified Workspace Screenshots (All 7 Modules)

| Module | Screenshot |
| --- | --- |
| **1. Overview** | ![Overview](docs/screenshots/01_overview.png) |
| **2. Code Workspace** | ![Code Workspace](docs/screenshots/02_code_workspace.png) |
| **3. AI Analysis** | ![AI Analysis](docs/screenshots/03_ai_analysis.png) |
| **4. Test Runner** | ![Test Runner](docs/screenshots/04_test_runner.png) |
| **5. Fix Verification** | ![Fix Verification](docs/screenshots/05_fix_verification.png) |
| **6. Learning Memory** | ![Learning Memory](docs/screenshots/06_learning_memory.png) |
| **7. Quality Reports** | ![Quality Reports](docs/screenshots/07_quality_reports.png) |

---

## Documentation & Audit Reports
- [Architecture Overview](docs/ARCHITECTURE.md)
- [Demo Guide](docs/DEMO_GUIDE.md)
- [Requirements Traceability](docs/REQUIREMENTS_TRACEABILITY.md)
- [Final Quality Report](docs/FINAL_QUALITY_REPORT.md)
- [UI/UX Audit & Refinement Report](UI_UX_AUDIT_REPORT.md)
- [Learning Memory Audit & Repair Report](LEARNING_MEMORY_AUDIT_REPORT.md)

---

## Verified Execution Results
- **Application Tests:** `40 passed` (`pytest backend\tests -v`), `npm run build` (`tsc -b && vite build`, `1612` modules) passed.
- **Static Analysis (*Buggy Store*):** `29` findings (`AST: 2`, `Ruff: 11`, `Bandit: 11`, `Quality Engine: 5`) across `7` Python files (`148` code LOC).
- **Security & Consent Controls:** Explicit backend `HTTP 403` enforcement verified on `/ai-analyze`, `/tests/generate`, `/test-runs/{id}/debug`, `/tests/run`, and `/verify-fix`, alongside chunked `413` ZIP upload limits, HTTPS-only GitHub imports, secret redaction, and Docker `--network none` sandbox isolation.
- **Learning Memory Acceptance:** Verified on an isolated SQLite + `uvicorn` + Docker instance (`0 -> 3` distinct bug categories `Arithmetic Error`, `Input Validation`, `Off-by-One Error`; duplicate deduplication; failed-patch exclusion; live Groq `openai/gpt-oss-120b` cross-project retrieval at `similarity_score: 0.1861`; and persistence after backend restart). See [LEARNING_MEMORY_AUDIT_REPORT.md](LEARNING_MEMORY_AUDIT_REPORT.md).
- **Responsive UI Audit:** Playwright verified `63` checks (`320px`–`1920px` + `1280x680` across all 7 modules) with `0` horizontal overflow, `0` WCAG AA contrast warnings, `0` console/5xx errors, and verified Markdown/JSON/print exports. See [UI_UX_AUDIT_REPORT.md](UI_UX_AUDIT_REPORT.md).

---

## Known Limitations & Future Improvements
- **Python-Only Scope:** Initial release supports Python projects only.
- **Container Isolation:** Hardened Docker flags (`--network none`, `--read-only`, `512m`, `UID 10001`, `--cap-drop ALL`) reduce host risk but do not form an absolute security guarantee.
- **Untrusted Dependencies:** Imported `requirements.txt` packages outside the runner image (`pytest`, `pytest-cov`, `coverage`, `requests`, `PyYAML`, `pydantic`) are not auto-installed.
- **Groq Free-Tier Limits:** Configured `on_demand` models have an `8,000 TPM` limit; automatic `Retry-After` backoff and fallback mitigate transient `429` limits.
- **Automated Browser Check:** Playwright Chromium verification passed across `320px`–`1920px` (`0` overflows, `0` overlaps) and isolated 9-stage click-through (`testpilot-runner:py312` + live Groq); multi-failure batch debugging on free-tier `8,000 TPM` remains subject to Groq cooldown throttling (`429`) when burst-called right after earlier AI stages.
- **Future Improvements:** Multi-language support, isolated per-language runner images, async job queue (Celery/Redis) for multi-user scale, and CI/CD PR webhook integration.
