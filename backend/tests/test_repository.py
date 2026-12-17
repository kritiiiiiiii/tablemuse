"""Tests for local repository implementations and DynamoDB-equivalent semantics."""

from __future__ import annotations

from pathlib import Path

import pytest

from models.arrangements import Arrangement, Assignment
from models.events import EventCreate
from models.guests import GuestCreate
from models.tables import TableCreate
from services.local_repository import InMemoryRepository, LocalJsonRepository
from services.repository import ConflictError, NotFoundError


def test_local_json_repository_persists_across_reload(tmp_path: Path):
    repo1 = LocalJsonRepository(tmp_path)
    ev = repo1.create_event(
        EventCreate(
            event_id="EVT1",
            event_name="Winter Gala",
            venue_name="Frost Hall",
            event_date="2026-12-20",
        )
    )
    repo1.create_guest(ev.event_id, GuestCreate(guest_id="G1", name="Aarav Sharma"))
    repo1.create_table(
        ev.event_id,
        TableCreate(table_id="T1", table_name="VIP 1", capacity=8, zone="VIP", is_accessible=True),
    )

    repo2 = LocalJsonRepository(tmp_path)
    loaded_ev = repo2.get_event("EVT1")
    assert loaded_ev.event_name == "Winter Gala"
    assert loaded_ev.total_guests == 1
    assert len(repo2.list_guests("EVT1")) == 1
    assert len(repo2.list_tables("EVT1")) == 1


def test_assignment_uniqueness_and_arrangement_versioning():
    repo = InMemoryRepository()
    ev = repo.create_event(
        EventCreate(event_id="E1", event_name="E1", venue_name="V1", event_date="2026-12-20")
    )
    arr = Arrangement(
        arrangement_id="ARR001",
        event_id=ev.event_id,
        version=1,
        status="valid",
        preference_score=90,
        total_guests=1,
        assigned_guests=1,
        unassigned_guests=0,
        constraint_violations=0,
        tables_used=1,
        created_at="2026-12-17T00:00:00Z",
        updated_at="2026-12-17T00:00:00Z",
    )
    repo.create_arrangement(arr)
    a1 = Assignment(
        assignment_id="ARR001#G1",
        event_id=ev.event_id,
        arrangement_id="ARR001",
        guest_id="G1",
        table_id="T1",
        assigned_at="2026-12-17T00:00:00Z",
    )
    repo.save_assignments(ev.event_id, "ARR001", [a1])

    with pytest.raises(ConflictError):
        repo.save_assignments(ev.event_id, "ARR001", [a1])


def test_event_deletion_cleans_up_all_child_records(tmp_path: Path):
    repo = LocalJsonRepository(tmp_path)
    ev = repo.create_event(
        EventCreate(event_id="E1", event_name="E1", venue_name="V1", event_date="2026-12-20")
    )
    repo.create_guest("E1", GuestCreate(guest_id="G1", name="Guest 1"))
    repo.create_table("E1", TableCreate(table_id="T1", table_name="T1", capacity=4))
    repo.delete_event("E1")

    with pytest.raises(NotFoundError):
        repo.get_event("E1")
    with pytest.raises(NotFoundError):
        repo.list_guests("E1")
    with pytest.raises(NotFoundError):
        repo.list_tables("E1")
