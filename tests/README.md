# TableMuse Test Suite Structure

This repository separates isolated backend unit/API tests from cross-stack end-to-end tests:

- **`backend/tests/`**: Fast Python unit and FastAPI `TestClient` integration tests configured in `backend/pyproject.toml` (`pythonpath = ["."]`, `testpaths = ["tests"]`). Covers the standalone optimizer, local repository persistence, API endpoints, and edge cases.
- **`tests/` (root)**: Cross-stack end-to-end workflow and verification tests exercising full organizer journeys against the running local stack (Batch 2+).
- **`frontend/src/`**: Component and service unit tests run via `Vitest` + React Testing Library.
