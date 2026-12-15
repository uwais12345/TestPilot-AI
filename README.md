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
- **Groq AI Defect Reasoning & Behaviour-Driven Pytest Generation:** Uses `openai/gpt-oss-120b` (fallback `openai/gpt-oss-20b`) with Pydantic JSON validation, secret redaction, HTTP `429` `Retry-After` bounded backoff (max 3 retries), per-model `8,000` TPM budget tracking, prompt-injection delimiters, contract-grounded test generation, and AST symbol/duplicate validation.
- **Smart Analysis Pipeline (`Run Complete Analysis`):** Orchestrates validation, AST parsing, static analysis, consent-gated Groq reasoning, test generation, permission-gated Docker execution, failure debugging, and consolidated reporting with real stage telemetry and failed-stage retry.
- **Isolated Docker Test Execution & Coverage:** Ephemeral Linux container (`testpilot-runner:py312`, `--network none`, `512m` RAM, `1` CPU, `pids-limit 64`, `--read-only`, `--cap-drop ALL`, `UID 10001`) requiring explicit user permission, producing JUnit XML outcomes and measured source coverage (tests excluded).
- **AI Debugging & Temporary Sandbox Fix Verification:** Batches failed tests into compact source-trimmed contexts, requires separate approval to test unified diffs **only** inside a fresh temporary sandbox copy, tracks test identities (`newly_passing`, `unchanged_passing`, `still_failing`, `regressed`), and verifies SHA-256 integrity of original workspace files.
- **Persistent Self-Learning Memory:** Uses `scikit-learn` TF-IDF cosine similarity over SQLite-persisted verified patterns (`threshold=0.12`, `top_k=3`) to provide advisory context in future AI analyses (excluding rejected and regressive corrections).
- **Consolidated Quality Report & Export:** Aggregates persisted SQLite records into a 17-section structured report with Markdown, JSON, and white-background Print/PDF export.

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
├── docs/                  # PHASE_1..4_REPORT.md, ARCHITECTURE.md, FINAL_QUALITY_REPORT.md, etc.
├── .env.example
├── .gitignore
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
| `POST` | `/api/projects/{id}/tests/generate` | Generate AST-validated Pytest suites |
| `GET` | `/api/projects/{id}/tests` | List generated Pytest suites |
| `POST` | `/api/projects/{id}/tests/run` | Permission-gated Docker test execution |
| `GET` | `/api/projects/{id}/test-runs` | List test execution history |
| `GET` | `/api/test-runs/{run_id}` | Detailed test results and coverage |
| `POST` | `/api/test-runs/{run_id}/debug` | Consent-gated Groq failure debugging |
| `POST` | `/api/projects/{id}/verify-fix` | Approved temporary sandbox patch verification |
| `GET` | `/api/learning/patterns` | List persistent verified bug patterns |
| `GET` | `/api/learning/stats` | Learning memory statistics |
| `POST` | `/api/learning/{id}/feedback` | Record `accepted` or `rejected` feedback |
| `GET` | `/api/projects/{id}/report` | Consolidated JSON quality report |
| `GET` | `/api/projects/{id}/report/export` | Download Markdown (`?format=markdown`) or JSON report |

---

## Verified Demonstration Results (*Buggy Store*)
- **Application Tests:** `39 passed, 1 warning, 0 failed` (`pytest backend\tests -v`), `npm run build` (`tsc -b && vite build`, `1611` modules) passed.
- **Static Analysis:** `29` findings (`AST: 2`, `Ruff: 11`, `Bandit: 11`, `Quality Engine: 5`) across `7` Python files (`148` code LOC).
- **Groq AI Analysis & Security:** `openai/gpt-oss-120b` (fallback `openai/gpt-oss-20b`) enforces explicit backend/frontend consent (`HTTP 403` when absent or `false`), redacts secrets before external requests, and generates AST-validated Pytest suites.
- **Isolated E2E Browser Click-Through:** Verified across all 9 stages (`Import -> Static Analysis -> AI Analysis -> Generate Tests -> Docker Execution -> Single-Failure Debug -> Fix Verification -> Learning Memory -> Report Export`) on an isolated SQLite database (`0` console/page/5xx errors; Markdown `12,714` B, JSON `47,093` B, printed PDF `102,123` B).

---

## Known Limitations & Future Improvements
- **Python-Only Scope:** Initial release supports Python projects only.
- **Container Isolation:** Hardened Docker flags (`--network none`, `--read-only`, `512m`, `UID 10001`, `--cap-drop ALL`) reduce host risk but do not form an absolute security guarantee.
- **Untrusted Dependencies:** Imported `requirements.txt` packages outside the runner image (`pytest`, `pytest-cov`, `coverage`, `requests`, `PyYAML`, `pydantic`) are not auto-installed.
- **Groq Free-Tier Limits:** Configured `on_demand` models have an `8,000 TPM` limit; automatic `Retry-After` backoff and fallback mitigate transient `429` limits.
- **Automated Browser Check:** Playwright Chromium verification passed across `320px`–`1920px` (`0` overflows, `0` overlaps) and isolated 9-stage click-through (`testpilot-runner:py312` + live Groq); multi-failure batch debugging on free-tier `8,000 TPM` remains subject to Groq cooldown throttling (`429`) when burst-called right after earlier AI stages.
- **Future Improvements:** Multi-language support, isolated per-language runner images, async job queue (Celery/Redis) for multi-user scale, and CI/CD PR webhook integration.
