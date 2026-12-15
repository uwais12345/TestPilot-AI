# TestPilot AI — System Architecture

## 1. High-Level Component Architecture

```text
+-------------------------------------------------------------------+
|               Frontend: React + Vite + TypeScript                 |
|  TopBar | FileExplorerPanel | CodeViewerPanel | IssuesPanel       |
|  BottomPanel (Runner, Learning, Pytests, Quality, Summary, Report)|
+---------------------------------+---------------------------------+
                                  | HTTP/JSON (localhost:5173 -> 8000)
                                  v
+-------------------------------------------------------------------+
|                    Backend: FastAPI + Pydantic v2                 |
|                      backend/app/routes/api.py                    |
+--------+------------------+-------------------+-------------------+
         |                  |                   |
         v                  v                   v
+----------------+ +-----------------+ +----------------------------+
| Project        | | Static & AST    | | Groq AI & Self-Learning    |
| Ingestion      | | Analyzers       | | (groq_client, ai_analysis, |
| (ZIP / GitHub  | | (ast.parse,     | |  test_generation,          |
|  / Demo)       | |  Ruff, Bandit,  | |  debugging, learning)      |
+--------+-------+ |  Quality)       | +-------------+--------------+
         |         +--------+--------+               |
         v                  |                        v
+----------------+          |         +-----------------------------+
| Isolated       |          |         | Ephemeral Docker Runner     |
| Workspaces     |          |         | testpilot-runner:py312      |
| (read-only     |          |         | --network none --read-only  |
|  after import) |          |         | 512m RAM | 1 CPU | UID 10001|
+----------------+          |         +--------------+--------------+
                            |                        |
                            v                        v
                  +-------------------------------------------+
                  |     SQLite + SQLAlchemy ORM               |
                  |  projects, analysis_runs, findings,       |
                  |  ai_analyses, ai_findings, generated_tests|
                  |  test_runs, test_results, debug_analyses, |
                  |  fix_verifications, learning_patterns     |
                  +-------------------------------------------+
```

---

## 2. Core Pipelines

### 2.1 Source Ingestion & AST Parsing
- **Ingestion (`project_service.py`, `path_safety.py`):** Validates `.zip` uploads (rejecting symlinks, path traversal, drive-qualified paths, excessive file counts, and ZIP bombs) and public `https://github.com` URLs (shallow clone with `shell=False`, `core.hooksPath=nul`, `submodule.recurse=false`, `core.symlinks=false`).
- **AST Parser (`parser_service.py`):** Uses `ast.parse` without executing or importing code. Extracts functions, classes, arguments, line spans, internal/stdlib/external imports, `requirements.txt`/`pyproject.toml` declarations, and placeholder functions while isolating syntax errors per file.

### 2.2 Static, Security & Quality Analysis
- **Ruff (`static_analysis_service.py`):** Invoked with `--isolated --no-fix --no-cache --output-format json` so untrusted repo configs are ignored and source files are untouched.
- **Bandit (`security_analysis_service.py`):** Invoked with trusted `trusted_bandit.ini` and isolated `LOCALAPPDATA` stevedore cache (`backend/data/.stevedore_cache`). Raises `ScannerExecutionError` (HTTP `502`) on failure rather than returning false zero findings.
- **Quality Engine (`quality_service.py`):** Computes measured LOC/symbol counts and heuristic metrics (cyclomatic complexity, nesting depth, function length, normalized AST SHA-256 duplicate detection).

### 2.3 Groq Structured Inference & Pytest Generation
- **Groq Client (`groq_client.py`):** Reads `GROQ_API_KEY` via Pydantic `SecretStr`. Uses `openai/gpt-oss-120b` with structured Pydantic validation, JSON repair retry, HTTP 429 `Retry-After` backoff, and `openai/gpt-oss-20b` fallback.
- **Pytest Generator (`test_generation_service.py`):** Generates structured `test_lines`, validates syntax with `ast.parse`, and stores suites in SQLite without writing into or executing inside imported workspaces.

### 2.4 Docker Test Execution, Debugging & Temporary Fix Verification
- **Docker Runner (`test_execution_service.py`, `test_result_service.py`):** Requires explicit `permission_granted=true`. Stages source files (`:ro`) and selected generated tests (`:ro`) into an ephemeral container (`--network none`, `512m`, `1` CPU, `pids-limit 64`, `--read-only`, `--cap-drop ALL`, `no-new-privileges`, `UID 10001`), parses JUnit XML (with XXE rejection) and `coverage.json` (excluding test files).
- **Groq Failure Debugger (`debugging_service.py`):** Requires `source_sharing_consent=true`, redacts secrets, validates replacement syntax via `ast.parse`, and generates a unified diff.
- **Temporary Fix Verifier (`fix_verification_service.py`):** Requires separate `approval_granted=true`, applies the patch **only** in a temporary sandbox copy, re-runs the identical test suite, compares baseline vs corrected results, and verifies SHA-256 hashes of original workspace files remain unchanged.

### 2.5 Persistent Self-Learning Retrieval & Reporting
- **Self-Learning (`learning_service.py`):** Stores verified patterns and correction strategies in `learning_patterns`. Uses `scikit-learn` TF-IDF cosine similarity (with snake_case identifier expansion, `threshold=0.12`, `top_k=3`) to retrieve advisory patterns for future AI analyses. Rejected patterns are excluded permanently.
- **Quality Reporting (`report_service.py`):** Assembles persisted SQLite records into a structured JSON report and sanitized Markdown download without double-counting overlapping static and AI findingss.
