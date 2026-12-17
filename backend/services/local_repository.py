"""Local in-memory and JSON-file repository implementations."""

from __future__ import annotations

import json
from pathlib import Path
from threading import RLock
from uuid import uuid4

from models.arrangements import Arrangement, Assignment
from models.events import Event, EventCreate, EventUpdate, utc_now_iso
from models.guests import Guest, GuestCreate, GuestUpdate
from models.tables import Table, TableCreate, TableUpdate

from .repository import ConflictError, NotFoundError


def _new_id(prefix: str) -> str:
    return f"{prefix}-{uuid4().hex[:8].upper()}"


class InMemoryRepository:
    """Thread-safe local repository mimicking the five DynamoDB entity tables."""

    def __init__(self) -> None:
        self._lock = RLock()
        self._events: dict[str, Event] = {}
        self._guests: dict[str, dict[str, Guest]] = {}
        self._tables: dict[str, dict[str, Table]] = {}
        self._arrangements: dict[str, dict[str, Arrangement]] = {}
        self._assignments: dict[str, dict[str, Assignment]] = {}

    def _sync(self) -> None:
        """Hook overridden by JSON-backed repository to persist state."""

    def _require_event(self, event_id: str) -> Event:
        event = self._events.get(event_id)
        if event is None:
            raise NotFoundError(f"Event '{event_id}' not found.")
        return event

    def _refresh_guest_count(self, event_id: str) -> None:
        event = self._events[event_id]
        count = len(self._guests.get(event_id, {}))
        self._events[event_id] = event.model_copy(
            update={"total_guests": count, "updated_at": utc_now_iso()}
        )

    # --- Events ---
    def create_event(self, payload: EventCreate) -> Event:
        with self._lock:
            event_id = (payload.event_id or _new_id("EVT")).strip()
            if event_id in self._events:
                raise ConflictError(f"Event '{event_id}' already exists.")
            now = utc_now_iso()
            event = Event(
                event_id=event_id,
                event_name=payload.event_name,
                venue_name=payload.venue_name,
                event_date=payload.event_date,
                total_guests=0,
                constraints=payload.constraints,
                active_arrangement_id=None,
                created_at=now,
                updated_at=now,
            )
            self._events[event_id] = event
            self._guests[event_id] = {}
            self._tables[event_id] = {}
            self._arrangements[event_id] = {}
            self._assignments[event_id] = {}
            self._sync()
            return event

    def get_event(self, event_id: str) -> Event:
        with self._lock:
            return self._require_event(event_id)

    def list_events(self) -> list[Event]:
        with self._lock:
            return sorted(self._events.values(), key=lambda e: e.created_at)

    def update_event(self, event_id: str, payload: EventUpdate) -> Event:
        with self._lock:
            event = self._require_event(event_id)
            updates = payload.model_dump(exclude_none=True)
            updates["updated_at"] = utc_now_iso()
            updated = Event.model_validate({**event.model_dump(), **updates})
            self._events[event_id] = updated
            self._sync()
            return updated

    def set_active_arrangement(self, event_id: str, arrangement_id: str | None) -> Event:
        with self._lock:
            event = self._require_event(event_id)
            updated = event.model_copy(
                update={
                    "active_arrangement_id": arrangement_id,
                    "updated_at": utc_now_iso(),
                }
            )
            self._events[event_id] = updated
            self._sync()
            return updated

    def delete_event(self, event_id: str) -> None:
        with self._lock:
            self._require_event(event_id)
            self._events.pop(event_id, None)
            self._guests.pop(event_id, None)
            self._tables.pop(event_id, None)
            self._arrangements.pop(event_id, None)
            self._assignments.pop(event_id, None)
            self._sync()

    # --- Guests ---
    def create_guest(self, event_id: str, payload: GuestCreate) -> Guest:
        with self._lock:
            self._require_event(event_id)
            guest_id = (payload.guest_id or _new_id("G")).strip()
            event_guests = self._guests[event_id]
            if guest_id in event_guests:
                raise ConflictError(
                    f"Guest '{guest_id}' already exists in event '{event_id}'."
                )
            guest = Guest(
                guest_id=guest_id,
                event_id=event_id,
                name=payload.name,
                group_id=payload.group_id,
                relationship=payload.relationship,
                is_elderly=payload.is_elderly,
                wheelchair_accessible=payload.wheelchair_accessible,
                vip_status=payload.vip_status,
                dietary_notes=payload.dietary_notes,
                attendance_status=payload.attendance_status,
            )
            event_guests[guest_id] = guest
            self._refresh_guest_count(event_id)
            self._sync()
            return guest

    def batch_create_guests(self, event_id: str, payloads: list[GuestCreate]) -> list[Guest]:
        with self._lock:
            self._require_event(event_id)
            event_guests = self._guests[event_id]
            created: list[Guest] = []
            seen_ids: set[str] = set()
            staged: list[Guest] = []
            for payload in payloads:
                guest_id = (payload.guest_id or _new_id("G")).strip()
                if guest_id in event_guests or guest_id in seen_ids:
                    raise ConflictError(
                        f"Duplicate guest_id '{guest_id}' in event '{event_id}'."
                    )
                seen_ids.add(guest_id)
                staged.append(
                    Guest(
                        guest_id=guest_id,
                        event_id=event_id,
                        name=payload.name,
                        group_id=payload.group_id,
                        relationship=payload.relationship,
                        is_elderly=payload.is_elderly,
                        wheelchair_accessible=payload.wheelchair_accessible,
                        vip_status=payload.vip_status,
                        dietary_notes=payload.dietary_notes,
                        attendance_status=payload.attendance_status,
                    )
                )
            for guest in staged:
                event_guests[guest.guest_id] = guest
                created.append(guest)
            self._refresh_guest_count(event_id)
            self._sync()
            return created

    def get_guest(self, event_id: str, guest_id: str) -> Guest:
        with self._lock:
            self._require_event(event_id)
            guest = self._guests[event_id].get(guest_id)
            if guest is None:
                raise NotFoundError(
                    f"Guest '{guest_id}' not found in event '{event_id}'."
                )
            return guest

    def list_guests(self, event_id: str) -> list[Guest]:
        with self._lock:
            self._require_event(event_id)
            return sorted(self._guests[event_id].values(), key=lambda g: g.guest_id)

    def update_guest(self, event_id: str, guest_id: str, payload: GuestUpdate) -> Guest:
        with self._lock:
            guest = self.get_guest(event_id, guest_id)
            updates = payload.model_dump(exclude_none=True)
            updated = Guest.model_validate({**guest.model_dump(), **updates})
            self._guests[event_id][guest_id] = updated
            self._sync()
            return updated

    def delete_guest(self, event_id: str, guest_id: str) -> None:
        with self._lock:
            self.get_guest(event_id, guest_id)
            self._guests[event_id].pop(guest_id, None)
            self._refresh_guest_count(event_id)
            self._sync()

    # --- Tables ---
    def create_table(self, event_id: str, payload: TableCreate) -> Table:
        with self._lock:
            self._require_event(event_id)
            table_id = (payload.table_id or _new_id("TBL")).strip()
            event_tables = self._tables[event_id]
            if table_id in event_tables:
                raise ConflictError(
                    f"Table '{table_id}' already exists in event '{event_id}'."
                )
            table = Table(
                table_id=table_id,
                event_id=event_id,
                table_name=payload.table_name,
                capacity=payload.capacity,
                zone=payload.zone,
                is_accessible=payload.is_accessible,
                location_x=payload.location_x,
                location_y=payload.location_y,
            )
            event_tables[table_id] = table
            self._sync()
            return table

    def get_table(self, event_id: str, table_id: str) -> Table:
        with self._lock:
            self._require_event(event_id)
            table = self._tables[event_id].get(table_id)
            if table is None:
                raise NotFoundError(
                    f"Table '{table_id}' not found in event '{event_id}'."
                )
            return table

    def list_tables(self, event_id: str) -> list[Table]:
        with self._lock:
            self._require_event(event_id)
            return sorted(self._tables[event_id].values(), key=lambda t: t.table_id)

    def update_table(self, event_id: str, table_id: str, payload: TableUpdate) -> Table:
        with self._lock:
            table = self.get_table(event_id, table_id)
            updates = payload.model_dump(exclude_none=True)
            updated = Table.model_validate({**table.model_dump(), **updates})
            self._tables[event_id][table_id] = updated
            self._sync()
            return updated

    def delete_table(self, event_id: str, table_id: str) -> None:
        with self._lock:
            self.get_table(event_id, table_id)
            self._tables[event_id].pop(table_id, None)
            self._sync()

    # --- Arrangements ---
    def create_arrangement(self, arrangement: Arrangement) -> Arrangement:
        with self._lock:
            self._require_event(arrangement.event_id)
            event_arrs = self._arrangements[arrangement.event_id]
            if arrangement.arrangement_id in event_arrs:
                raise ConflictError(
                    f"Arrangement '{arrangement.arrangement_id}' already exists."
                )
            event_arrs[arrangement.arrangement_id] = arrangement
            self._sync()
            return arrangement

    def get_arrangement(self, event_id: str, arrangement_id: str) -> Arrangement:
        with self._lock:
            self._require_event(event_id)
            arr = self._arrangements[event_id].get(arrangement_id)
            if arr is None:
                raise NotFoundError(
                    f"Arrangement '{arrangement_id}' not found in event '{event_id}'."
                )
            return arr

    def list_arrangements(self, event_id: str) -> list[Arrangement]:
        with self._lock:
            self._require_event(event_id)
            return sorted(
                self._arrangements[event_id].values(),
                key=lambda a: a.version,
                reverse=True,
            )

    def update_arrangement(self, arrangement: Arrangement) -> Arrangement:
        with self._lock:
            self.get_arrangement(arrangement.event_id, arrangement.arrangement_id)
            self._arrangements[arrangement.event_id][
                arrangement.arrangement_id
            ] = arrangement
            self._sync()
            return arrangement

    # --- Assignments ---
    def save_assignments(
        self, event_id: str, arrangement_id: str, assignments: list[Assignment]
    ) -> list[Assignment]:
        with self._lock:
            self._require_event(event_id)
            event_assigns = self._assignments[event_id]
            seen_keys: set[str] = set()
            for item in assignments:
                if item.event_id != event_id or item.arrangement_id != arrangement_id:
                    raise ConflictError("Assignment event/arrangement mismatch.")
                if item.assignment_id in seen_keys or item.assignment_id in event_assigns:
                    raise ConflictError(
                        f"Duplicate assignment '{item.assignment_id}' in event '{event_id}'."
                    )
                seen_keys.add(item.assignment_id)

            for item in assignments:
                event_assigns[item.assignment_id] = item
            self._sync()
            return sorted(assignments, key=lambda a: a.guest_id)

    def list_assignments(self, event_id: str, arrangement_id: str) -> list[Assignment]:
        with self._lock:
            self._require_event(event_id)
            prefix = f"{arrangement_id}#"
            return sorted(
                (
                    item
                    for key, item in self._assignments[event_id].items()
                    if key.startswith(prefix)
                ),
                key=lambda a: a.guest_id,
            )

    def get_assignment(self, event_id: str, assignment_id: str) -> Assignment:
        with self._lock:
            self._require_event(event_id)
            item = self._assignments[event_id].get(assignment_id)
            if item is None:
                raise NotFoundError(
                    f"Assignment '{assignment_id}' not found in event '{event_id}'."
                )
            return item

    def update_assignment(self, assignment: Assignment) -> Assignment:
        with self._lock:
            self.get_assignment(assignment.event_id, assignment.assignment_id)
            self._assignments[assignment.event_id][
                assignment.assignment_id
            ] = assignment
            self._sync()
            return assignment

    def delete_guest_assignments(self, event_id: str, guest_id: str) -> None:
        with self._lock:
            self._require_event(event_id)
            to_remove = [
                key
                for key, item in self._assignments[event_id].items()
                if item.guest_id == guest_id
            ]
            for key in to_remove:
                self._assignments[event_id].pop(key, None)
            self._sync()


class LocalJsonRepository(InMemoryRepository):
    """JSON-file backed repository for local development persistence across restarts."""

    def __init__(self, data_dir: Path) -> None:
        super().__init__()
        self._data_dir = Path(data_dir)
        self._data_dir.mkdir(parents=True, exist_ok=True)
        self._state_file = self._data_dir / "tablemuse_store.json"
        self._load()

    def _load(self) -> None:
        if not self._state_file.exists():
            return
        raw = json.loads(self._state_file.read_text(encoding="utf-8"))
        for eid, ev_data in raw.get("events", {}).items():
            self._events[eid] = Event.model_validate(ev_data)
            self._guests[eid] = {
                gid: Guest.model_validate(g)
                for gid, g in raw.get("guests", {}).get(eid, {}).items()
            }
            self._tables[eid] = {
                tid: Table.model_validate(t)
                for tid, t in raw.get("tables", {}).get(eid, {}).items()
            }
            self._arrangements[eid] = {
                aid: Arrangement.model_validate(a)
                for aid, a in raw.get("arrangements", {}).get(eid, {}).items()
            }
            self._assignments[eid] = {
                asid: Assignment.model_validate(a)
                for asid, a in raw.get("assignments", {}).get(eid, {}).items()
            }

    def _sync(self) -> None:
        payload = {
            "events": {eid: ev.model_dump() for eid, ev in self._events.items()},
            "guests": {
                eid: {gid: g.model_dump() for gid, g in gmap.items()}
                for eid, gmap in self._guests.items()
            },
            "tables": {
                eid: {tid: t.model_dump() for tid, t in tmap.items()}
                for eid, tmap in self._tables.items()
            },
            "arrangements": {
                eid: {aid: a.model_dump() for aid, a in amap.items()}
                for eid, amap in self._arrangements.items()
            },
            "assignments": {
                eid: {asid: a.model_dump() for asid, a in asmap.items()}
                for eid, asmap in self._assignments.items()
            },
        }
        tmp_path = self._state_file.with_suffix(".tmp")
        tmp_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        tmp_path.replace(self._state_file)
