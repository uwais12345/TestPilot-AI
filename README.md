# TestPilot AI — Phase 1: Foundation and Static Code Analysis

**TestPilot AI** is an AI-powered software quality assurance platform developed for Python codebases.  
Phase 1 establishes the security-hardened full-stack foundation: isolated project ingestion, AST parsing & dependency discovery, Ruff static analysis, Bandit security scanning, AST-based code quality & duplication metrics, SQLite persistence, and a dark-theme developer code inspection workspace.

> **Important Security Boundaries (Phase 1):**
> - Uploaded or cloned source code is **never executed** and its dependencies are **never installed**.
> - Original project files are **never modified** (auto-fixing is disabled).
> - Unit tests inside imported projects (including `demo_project/tests/`) are **not executed** until Phase 3.

---

## Project Structure

```text
shortfundly_Task/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── trusted_bandit.ini
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── routes/
│   │   ├── services/
│   │   │   ├── project_service.py
│   │   │   ├── parser_service.py
│   │   │   ├── static_analysis_service.py
│   │   │   ├── security_analysis_service.py
│   │   │   ├── quality_service.py
│   │   │   └── analysis_service.py
│   │   └── utils/
│   │       └── path_safety.py
│   ├── tests/
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── services/api.ts
│   │   ├── types/api.ts
│   │   ├── utils/severity.ts
│   │   └── App.tsx
│   ├── package.json
│   └── vite.config.ts
├── demo_project/          # "Buggy Store" defective sample project
├── docs/
│   └── PHASE_1_REPORT.md
├── .env.example
├── .gitignore
└── README.md
```

---

## Windows Setup & Startup Commands

### Prerequisites
- **Python 3.12+**
- **Node.js 20+** and **npm**
- **Git** (for cloning public `https://github.com` repositories)

### 1. Configure Environment (Optional)
```powershell
Copy-Item .env.example .env
```

### 2. Backend Setup & Startup (FastAPI on `127.0.0.1:8000`)
```powershell
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Frontend Setup & Startup (Vite + React on `127.0.0.1:5173`)
Open a second PowerShell terminal in the repository root:
```powershell
Set-Location frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173` in your browser, click **Load Demo Project**, and click **Run Analysis**.

---

## Running Verification Tests

### Backend Application Tests (Pytest)
```powershell
backend\.venv\Scripts\python.exe -m pytest backend\tests -v
```

### Frontend Production Build
```powershell
Set-Location frontend
npm run build
```

---

## API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Check backend health |
| `POST` | `/api/projects/upload` | Upload and safely extract a Python project ZIP |
| `POST` | `/api/projects/import` | Import a public `https://github.com` repository |
| `POST` | `/api/projects/demo` | Create an isolated copy of the *Buggy Store* demo project |
| `GET` | `/api/projects` | List imported projects |
| `GET` | `/api/projects/{project_id}/files` | Return the filtered source file tree |
| `GET` | `/api/projects/{project_id}/source?path=...` | Safely return a validated relative source file |
| `POST` | `/api/projects/{project_id}/analyze` | Run AST, Ruff, Bandit, and Quality Engine analysis |
| `GET` | `/api/projects/{project_id}/findings` | Return persisted static analysis findings |
| `GET` | `/api/projects/{project_id}/summary` | Return metrics, dependencies, logs, and summary |
