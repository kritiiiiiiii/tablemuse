# TableMuse REST API Specification

Base URL (local): `http://127.0.0.1:8000`

## Health & Root
- `GET /` — API welcome & running status
- `GET /health` — Service health check (`status: "healthy"`)

## Events
- `POST /events` — Create an event
- `GET /events` — List all events
- `GET /events/{event_id}` — Get event details
- `PUT /events/{event_id}` — Update event metadata/constraints
- `DELETE /events/{event_id}` — Delete an event and all child records

## Guests
- `POST /events/{event_id}/guests` — Add a guest
- `GET /events/{event_id}/guests?search=...` — List/search guests for an event
- `PUT /events/{event_id}/guests/{guest_id}` — Update a guest
- `DELETE /events/{event_id}/guests/{guest_id}` — Delete a guest (and clean up active/constraint references safely)
- `POST /events/{event_id}/guests/import` — Import guests from CSV payload/file with strict row-level validation errors

## Tables
- `POST /events/{event_id}/tables` — Create a venue table
- `GET /events/{event_id}/tables` — List tables for an event
- `PUT /events/{event_id}/tables/{table_id}` — Update table attributes (rejects capacity shrink below current active occupancy)
- `DELETE /events/{event_id}/tables/{table_id}` — Delete a table (rejects if active assignments exist unless forced/reassigned)

## Seating, Constraints & Validation
- `POST /events/{event_id}/constraints` — Save/replace seating constraints (`together`, `separate`, `preferred_zones`) with contradiction checks
- `POST /events/{event_id}/generate` — Run deterministic optimizer, persist a new arrangement version + assignments, and set active arrangement if valid (`422` if infeasible)
- `GET /events/{event_id}/assignments?arrangement_id=...` — Get assignments (defaults to active arrangement)
- `POST /events/{event_id}/validate?arrangement_id=...` — Validate an arrangement against all hard constraints and calculate soft preference score
- `PUT /events/{event_id}/assignments/{assignment_id}` — Manually reassign a guest to another table after backend hard-constraint validation

## Arrangements (Versioning)
- `GET /events/{event_id}/arrangements` — List arrangement versions for an event
- `GET /events/{event_id}/arrangements/active` — Retrieve the active arrangement
- `GET /events/{event_id}/arrangements/{arrangement_id}` — Retrieve a specific arrangement
- `PUT /events/{event_id}/arrangements/{arrangement_id}/activate` — Switch active arrangement if valid/present
- `GET /events/{event_id}/arrangements/{arrangement_id}/assignments` — List assignments belonging to a specific arrangement

## Export
- `GET /events/{event_id}/export?arrangement_id=...` — Export guest-to-table assignments as CSV (`text/csv`)
