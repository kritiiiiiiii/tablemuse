# TableMuse Architecture

**TableMuse** — *Intelligent Seating. Thoughtful Celebrations.*

## 1. Local Development Architecture (Batches 1–2)

```text
React + TypeScript + Vite (localhost:5173)
  │  (/events, /health dev proxy + CORS)
  ▼
FastAPI Application (backend/main.py, Python 3.13, uvicorn)
  ├── Routers (backend/routers/)
  ├── Services & Repository Abstraction (backend/services/)
  │     └── LocalJsonRepository (backend/.local_data/) / InMemoryRepository
  └── Standalone Seating Optimizer (backend/optimizer/)
        └── Pure Python: zero FastAPI, AWS, or persistence dependencies
```

- **Backend entrypoint**: `backend/main.py` preserves `app = FastAPI(...)`, `GET /`, `GET /health`, and `handler = Mangum(app)`.
- **Optimizer isolation**: `backend/optimizer/` operates exclusively on pure domain structures and never imports `fastapi`, `boto3`, or persistence modules.
- **Persistence boundary**: All API routes interact with an `EventRepository` interface in `backend/services/repository.py`, enabling seamless local development today and a DynamoDB adapter in Batch 3 without modifying routes or the optimizer.

## 2. Target AWS Architecture (Batch 3 — Pending Explicit Approval)

```text
React Frontend (AWS Amplify Hosting)
  ▼
Amazon API Gateway (HTTP API)
  ▼
AWS Lambda (Python 3.13 + Mangum(app))
  ▼
FastAPI Application + Services + Optimizer
  ▼
Amazon DynamoDB (5 Tables, PAY_PER_REQUEST, ap-south-1)
  └── CloudWatch Logs (operational metrics/errors, no sensitive guest PII)
```

## 3. DynamoDB Schema & Access Patterns (5-Table Design)

All five tables use `event_id` (`S`) as the Partition Key to guarantee strict event isolation and event-scoped `Query` access without table scans on child entities:

| Table | PK | SK | Purpose & Key Design |
|---|---|---|---|
| `TableMuse-Events` | `event_id` | — | Event metadata, `constraints`, `total_guests`, `active_arrangement_id` |
| `TableMuse-Guests` | `event_id` | `guest_id` | Guest records scoped to event |
| `TableMuse-Tables` | `event_id` | `table_id` | Venue tables, zones, capacities, accessibility, coordinates |
| `TableMuse-Arrangements` | `event_id` | `arrangement_id` | Versioned seating arrangements (`version`, `status`, `preference_score`, `validation_summary`) |
| `TableMuse-Assignments` | `event_id` | `assignment_id` | Deterministic SK `{arrangement_id}#{guest_id}` enforcing <=1 assignment per guest per arrangement |

### Key Access Patterns & Consistency Rules
- **Arrangement versioning**: Each `/events/{event_id}/generate` execution creates a new `arrangement_id` with incremented `version` and its own assignment records; previous arrangements are preserved.
- **Assignment uniqueness**: Composite SK `{arrangement_id}#{guest_id}` prevents duplicate guest assignments in the same arrangement via conditional writes (`attribute_not_exists(assignment_id)`).
- **Arrangement-scoped lookup**: `Query` on `TableMuse-Assignments` with `event_id` + `begins_with(assignment_id, "{arrangement_id}#")`.
- **Pagination & batching**: All queries handle `LastEvaluatedKey`; bulk imports/writes batch in chunks of 25; event deletion cleans up child items across Guests, Tables, Arrangements, and Assignments.
