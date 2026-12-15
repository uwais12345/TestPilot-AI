# TestPilot AI — Live Demonstration Guide (6–8 Minutes)

> **Security Warning Before Recording:** Never open `backend/.env` or print environment variables during screen recording. All credentials are loaded automatically on the backend; the UI never displays `GROQ_API_KEY`.

---

## Pre-Demo Verification
1. Ensure Docker Desktop (`desktop-linux`) is running (`docker info`) and `testpilot-runner:py312` is built.
2. Start the FastAPI backend (`127.0.0.1:8000`) and React Vite frontend (`127.0.0.1:5173`).
3. Open `http://127.0.0.1:5173` in Google Chrome.
4. Confirm both status badges in the Top Bar show **Docker Ready** and **Groq: openai/gpt-oss-120b**.

---

## 6–8 Minute Demo Sequence

### Minute 0:00–1:00 — Project Ingestion & Workspace Tour
- **Action:** Click **Demo** (or **Load Buggy Store Demo**) in the empty state. Show the **Import** modal briefly (ZIP archive upload + public `https://github.com` clone with security limits).
- **Spoken Explanation:** *"TestPilot AI isolates every imported codebase into its own read-only workspace. It never executes uploaded code or installs untrusted requirements on the host."*
- **Show:** Left **Explorer** tree (`calculator.py`, `orders.py`, `validation.py`, `config.py`, `utils.py`, `tests/`) and syntax-highlighted **Code Viewer**.

### Minute 1:00–2:15 — Phase 1 Static, Security & Quality Analysis
- **Action:** Click **Static** (`Run Analysis`). Click a Bandit finding (`utils.py:10` `B301`) and a Quality finding (`orders.py` duplicate `compute_item_subtotal`), then inspect **Code Quality Metrics** in the bottom panel.
- **Spoken Explanation:** *"AST parsing, Ruff, Bandit, and our Quality Engine run in isolated mode without modifying source files, finding 29 static, security, duplication, and complexity issues while clearly separating measured LOC/symbol counts from heuristic thresholds."*

### Minute 2:15–3:30 — Phase 2 Groq AI Defect Reasoning & Pytest Generation
- **Action:** Click **AI Analyze** (or view the **AI Findings** tab), then click `calculator.py:13` (`calculate_discount`). Next, switch to **Generated Pytests** and show `test_calculator_ai.py` (`AST OK`).
- **Spoken Explanation:** *"Static linters miss semantic bugs like subtracting a raw discount percentage instead of multiplying by `1 - discount_percent / 100`. Groq (`openai/gpt-oss-120b`) flags the root cause, proposes a read-only patch, and generates AST-validated Pytest suites stored safely in SQLite."*

### Minute 3:30–5:00 — Phase 3 Isolated Docker Execution & Coverage
- **Action:** Click **Run Tests**. Show the **Execution Permission Modal** (`--network none`, `512m` RAM, `1` CPU, `UID 10001`, read-only mounts). Check the permission box and click **Run Selected Tests**.
- **Spoken Explanation:** *"Execution is blocked unless explicitly approved. Both developer-written tests and AI-generated tests run inside an ephemeral Linux container with no network and no Groq keys, producing real JUnit XML failures and measured source coverage excluding test files."*

### Minute 5:00–6:30 — AI Failure Debugging & Temporary Sandbox Fix Verification
- **Action:** In **Pytest Runner & Coverage**, check the source-sharing consent box and click **AI Debug Failure**. Review the generated unified diff for `calculator.py`. Check the separate sandbox patch approval box and click **Verify Fix in Sandbox**.
- **Spoken Explanation:** *"Groq analyzes the actual failing traceback (with secrets redacted) and proposes a minimal patch. After separate approval, the patch is applied ONLY to a fresh temporary sandbox copy—improving passing tests without touching the original imported workspace (SHA-256 verified unchanged)."*

### Minute 6:30–7:30 — Persistent Self-Learning & Consolidated Quality Report
- **Action:** Open the **Self-Learning** tab to show the persisted verified pattern (`1` verified, `Partially Verified`). Optionally load a second small project (`second_store.zip` with `apply_discount`) and run **AI Analyze** to show `Learning Memory Used` with the TF-IDF cosine similarity score (`0.2028`). Finally, open the **Quality Report** tab and click **Export Markdown** / **Export JSON**.
- **Spoken Explanation:** *"TestPilot AI uses persistent TF-IDF cosine similarity over verified bug patterns—not model retraining—to retrieve past verified strategies for similar defects, and compiles every static, AI, test, coverage, and verification artifact into an exportable quality report."*

---

## Manual Browser Verification Checklist
- [ ] Empty state loads cleanly with **Docker Ready** and **Groq** badges.
- [ ] **Demo** loads *Buggy Store* files and **Dependencies** panel.
- [ ] **Static** produces `29` findings; clicking a finding highlights the exact line.
- [ ] **AI Analyze** populates **AI Findings** with root cause, impact, and copyable patch.
- [ ] **Gen Pytest** populates **Generated Pytests** with `AST OK` badge.
- [ ] **Run Tests** enforces permission checkbox, executes in Docker, and displays pass/fail counts + coverage %.
- [ ] **AI Debug Failure** requires consent checkbox and displays unified diff.
- [ ] **Verify Fix in Sandbox** requires separate approval checkbox and displays baseline vs corrected comparison.
- [ ] **Self-Learning** tab displays stored verified pattern and accept/reject feedback buttons.
- [ ] **Quality Report** tab renders metrics separately (no double-counting) and downloads `.md` and `.json` exports.
