# TableMuse

**Intelligent Seating. Thoughtful Celebrations.**  
*Built by Team FrostByte*

TableMuse is an intelligent event seating and guest management platform built for large celebrations such as multi-family weddings (100–400 guests). It replaces error-prone spreadsheets with a deterministic, constraint-verified seating optimizer, an interactive visual seating chart, manual seat reassignment with live backend validation, arrangement versioning, and CSV import/export.

---

## Current Implementation Status

- **Local MVP: Complete & Verified**
  - Full-stack FastAPI + React/TypeScript application running locally with JSON-file persistence (`LocalJsonRepository` in `backend/.local_data/tablemuse_store.json`) and `InMemoryRepository`.
  - Automated checks passing: **28/28** backend tests, **1/1** cross-stack E2E test, **7/7** frontend tests, plus TypeScript/Vite production build and ESLint.
- **AWS Cloud Deployment: Planned (Not Yet Implemented)**
  - The repository is architected for AWS Lambda (`handler = Mangum(app)` in [`backend/main.py`](backend/main.py)), API Gateway, Amplify, and a 5-table Amazon DynamoDB schema via the [`EventRepository`](backend/services/repository.py) boundary (see [`docs/architecture.md`](docs/architecture.md)).
  - **AWS services are not deployed or integrated yet**: `DynamoDBRepository` has not been implemented in `backend/services/`, and `infrastructure/` is currently an empty placeholder directory.

---

## Problem & Solution

### The Problem
Organizing seating for 100–400 wedding guests involves juggling competing constraints simultaneously:
- Keeping specific families and couples together while separating guests who should not share a table.
- Ensuring wheelchair-accessible guests are strictly seated at accessible tables.
- Respecting table capacities and elderly comfort / VIP / venue zone preferences.
- Making last-minute manual seating edits without accidentally breaking a constraint elsewhere.

### The Solution
TableMuse separates **hard constraints** (never violated) from **soft preferences** (scored 0–100):
- **Deterministic Constraint Engine** ([`backend/optimizer/`](backend/optimizer/)): A pure-Python solver (zero FastAPI or persistence dependencies) that merges transitive `together` groups via union-find, enforces accessibility, capacity, and `separate` rules, and optimizes soft preferences via greedy placement + bounded local swaps/moves.
- **Guarded Manual Editing**: Every manual reassignment (`PUT /events/{event_id}/assignments/{assignment_id}`) is re-validated on the backend against all hard constraints, rejecting invalid moves with `HTTP 422` and structured violation details.
- **Versioned Arrangements**: Every generation saves an immutable arrangement version (`ARR001`, `ARR002`, ...) so organizers can tune scoring weights, compare preference scores, and switch the active arrangement at any time.

---

## Key Features

- **Multi-Event Workspace**: Create, edit, switch, and delete isolated events with independent guests, tables, constraints, and arrangements.
- **Guest Management & Strict CSV Import**: Full CRUD, search, attendance filtering (`confirmed`, `pending`, `declined`), dietary notes, and CSV upload/paste with client-side PapaParse preview and atomic backend row-level validation.
- **Venue Tables & Zones**: Configure capacities, accessibility flags, floorplan `(location_x, location_y)` coordinates, and zones (`VIP`, `Warm`, `Sheltered`, `Standard`), with guards against deleting occupied tables or shrinking capacity below active occupancy.
- **Hard & Soft Seating Constraints**: Define mandatory `together` groups, `separate` pairs, and soft `preferred_zones` with contradiction detection (`together` vs `separate` conflicts, unknown guests).
- **Deterministic Seating Optimizer**:
  - **Hard constraints**: Every confirmed guest seated once; non-confirmed guests excluded; table capacity respected; wheelchair users placed only at accessible tables; `together` groups kept together; `separate` pairs never share a table; no duplicate assignments.
  - **Soft scoring (0–100)** with configurable weights: Elderly Comfort (`30`), VIP Zone (`25`), Family Proximity (`20`), Preferred Zone (`15`), and Table Utilization (`10`).
- **Interactive Visual Seating Chart**: Switch between **Table Grid** and **Spatial Floorplan** views, adjust scoring weights, and perform inline quick-moves or dedicated reassignment on `/seating/edit`.
- **Arrangement History & CSV Export**: Compare saved arrangement versions, switch active versions, run full validation reports, and export guest-to-table seating plans as CSV.
- **Frosted Winter Design System**: Centralized branding and palette tokens in [`frontend/src/theme/tokens.ts`](frontend/src/theme/tokens.ts).

---

## Technology Stack & Architecture

### Tech Stack
- **Backend**: Python 3.13+, FastAPI, Pydantic v2, Uvicorn, Mangum (`handler` for future Lambda), `uv` (`backend/pyproject.toml`, `backend/uv.lock`).
- **Frontend**: React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4, React Router v7, Recharts, PapaParse, Lucide React (`frontend/package.json`).
- **Testing & Linting**: `pytest` + FastAPI `TestClient` + `httpx` (backend & E2E), `vitest` + `@testing-library/react` + `jsdom` + ESLint (frontend).

### Local Architecture
```text
React + TypeScript + Vite (http://localhost:5173)
  │  (/events & /health Vite dev proxy + CORS)
  ▼
FastAPI Application (backend/main.py, http://127.0.0.1:8000)
  ├── Routers (backend/routers/: events, guests, tables, seating, arrangements)
  ├── Services & Repository Boundary (backend/services/)
  │     └── LocalJsonRepository (backend/.local_data/tablemuse_store.json) / InMemoryRepository
  └── Standalone Optimizer (backend/optimizer/)
        └── Pure Python: zero FastAPI, AWS, or persistence dependencies
```

### Repository Structure
```text
tablemuse/
├── backend/
│   ├── main.py                  # FastAPI app, exception handlers, Mangum handler
│   ├── config.py                # Environment-backed Settings
│   ├── models/                  # Pydantic schemas (events, guests, tables, arrangements)
│   ├── optimizer/               # Pure-Python constraint solver, validator & scorer
│   ├── routers/                 # REST endpoints
│   ├── services/                # SeatingService, CSV service, EventRepository & local stores
│   ├── tests/                   # 28 unit, repository, optimizer & API tests
│   ├── pyproject.toml           # Python dependencies & pytest configuration
│   └── .env.example             # Default local backend environment variables
├── frontend/
│   ├── src/
│   │   ├── components/common/   # Layout, ConfirmDialog, EmptyState, StatusBadge
│   │   ├── data/                # Sharma Wedding demo loader & dataset
│   │   ├── hooks/               # WorkspaceProvider & state management
│   │   ├── pages/               # 11 application screens
│   │   ├── services/api.ts      # Typed REST client
│   │   ├── theme/tokens.ts      # Centralized Frosted Winter tokens
│   │   └── types/seating.ts     # TypeScript domain types
│   ├── package.json
│   ├── vite.config.ts           # Vite dev proxy (/events, /health) & Vitest config
│   └── .env.example
├── sample_data/
│   ├── sharma_wedding.json      # 120-guest, 14-table demo dataset
│   ├── sharma_wedding_guests.csv
│   └── infeasible_cases.json    # Negative test cases for hard-constraint failures
├── tests/
│   ├── README.md
│   └── test_e2e_workflow.py     # Cross-stack E2E workflow & restart persistence test
└── docs/
    ├── architecture.md          # Local architecture & target AWS 5-table DynamoDB design
    └── api.md                   # REST API endpoint specification
```

---

## Local Setup & Running the App

### Prerequisites
- **Python 3.13+** and **[`uv`](https://docs.astral.sh/uv/)** (recommended for managing the backend virtualenv and `uv.lock`)
- **Node.js 20+** and **npm**

### 1. Environment Configuration (Optional for Local Defaults)
Both backend and frontend ship with working local defaults. If you want explicit `.env` files:

- **Backend** ([`backend/.env.example`](backend/.env.example)):
  ```env
  APP_ENV=local
  CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
  STORAGE_BACKEND=local
  LOCAL_DATA_DIR=.local_data
  ```
  - `STORAGE_BACKEND` supports `local` (default, persists to `backend/.local_data/tablemuse_store.json`) or `memory` (`InMemoryRepository`).
  - `LOCAL_DATA_DIR` defaults to `.local_data` relative to `backend/` (or accepts an absolute path).

- **Frontend** ([`frontend/.env.example`](frontend/.env.example)):
  ```env
  VITE_API_BASE_URL=
  ```
  - Leave `VITE_API_BASE_URL` empty during local development so Vite proxies `/events` and `/health` to `VITE_DEV_PROXY_TARGET` (defaults to `http://127.0.0.1:8000` in [`frontend/vite.config.ts`](frontend/vite.config.ts)).

### 2. Start the Backend API
```bash
cd backend
uv sync
uv run uvicorn main:app --reload
```
- API base URL: `http://127.0.0.1:8000`
- Interactive OpenAPI / Swagger docs: `http://127.0.0.1:8000/docs`
- Health check: `http://127.0.0.1:8000/health`

### 3. Start the Frontend Web App
In a second terminal:
```bash
cd frontend
npm install
npm run dev
```
- Frontend URL: `http://localhost:5173`

---

## Running Tests, Lint & Build

### Backend Tests (28 tests)
```bash
cd backend
uv run pytest
```
*(Or from `backend/` using the virtual environment directly: `.venv/bin/pytest`.)*

### Cross-Stack End-to-End Test (1 test)
From the repository root (using the backend environment where `fastapi` and `pytest` are installed):
```bash
backend/.venv/bin/pytest tests/test_e2e_workflow.py
```

### Frontend Tests, Lint & Production Build (7 tests)
```bash
cd frontend
npm test -- --run
npm run lint
npm run build
```

---

## Demo Walkthrough: The Sharma Wedding (120 Guests)

TableMuse includes a complete synthetic wedding dataset (`The Sharma Wedding` at `Royal Winter Pavilion, Udaipur`, dated `2026-12-20`) with:
- **120 confirmed guests** (including elderly, wheelchair-accessible, and VIP guests across family groups)
- **14 venue tables** totaling **140 seats** (`2` VIP, `3` Warm, `3` Sheltered, `6` Standard; `6` wheelchair-accessible tables)
- **Constraints**: `7` together groups, `4` separate pairs, and `7` preferred-zone entries

### Step-by-Step Walkthrough
1. **Launch Demo**: Open `http://localhost:5173` and click **Launch Sharma Wedding Demo (120 Guests)** on the landing page (or **Load Sharma Wedding Demo** on `/events`). This creates the event, adds all 14 tables, imports the 120-guest CSV, saves constraints, and generates `ARR001`.
2. **Inspect Dashboard (`/dashboard`)**: View the 6 summary cards (Total Guests, Confirmed Guests, Total Tables, Assigned Guests, Available Seats, Arrangement Validity), the **Table Occupancy vs Capacity** chart, and the 5-criterion **Preference Score Breakdown**.
3. **Explore Visual Seating Chart (`/seating`)**:
   - Switch between **Table Grid** and **Floorplan** views.
   - Open **Scoring Weights**, adjust priorities (e.g., Elderly Comfort or VIP Zone), and click **Regenerate New Version** to produce `ARR002`.
4. **Test Guarded Manual Reassignment (`/seating` or `/seating/edit`)**:
   - Move a compatible guest to an open seat and observe the updated preference score and revalidation.
   - Attempt an invalid move (such as moving a wheelchair user to a non-accessible table, exceeding capacity, or splitting a `together` group) to verify the backend returns `HTTP 422` and blocks the invalid state.
5. **Switch Arrangement Versions (`/arrangements`)**: Compare `ARR001` and `ARR002` and activate either version with **Set as Active**.
6. **Validate & Export CSV (`/export`)**: Run validation against all hard constraints and click **Export CSV** to download the 120-row guest-to-table seating plan.

---

## Documentation Links

- **Architecture & Target AWS 5-Table Design**: [`docs/architecture.md`](docs/architecture.md)
- **REST API Specification**: [`docs/api.md`](docs/api.md)
- **Test Suite Structure**: [`tests/README.md`](tests/README.md)

---

## Credits & Disclosures

- **Team**: **FrostByte**
- **Dataset Disclosure**: All sample event data (`The Sharma Wedding` in [`sample_data/sharma_wedding.json`](sample_data/sharma_wedding.json) and [`sample_data/sharma_wedding_guests.csv`](sample_data/sharma_wedding_guests.csv), as well as [`sample_data/infeasible_cases.json`](sample_data/infeasible_cases.json)) is **100% synthetic** and created for demonstration and testing purposes.
- **AI-Assisted Development Disclosure**: AI coding assistants were used during ideation, scaffolding, implementation, documentation, and QA verification; all code, deterministic optimization logic, and test results were reviewed and verified by the team.
