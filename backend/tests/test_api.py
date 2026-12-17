"""FastAPI integration tests covering endpoints, CORS, validation, and edge cases."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from main import app
from services import InMemoryRepository, get_repository

SAMPLE_DIR = Path(__file__).resolve().parents[2] / "sample_data"


@pytest.fixture()
def client():
    repo = InMemoryRepository()
    app.dependency_overrides[get_repository] = lambda: repo
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def _create_sample_event(client: TestClient) -> str:
    res = client.post(
        "/events",
        json={
            "event_name": "Winter Celebration",
            "venue_name": "Glacier Hall",
            "event_date": "2026-12-20",
        },
    )
    assert res.status_code == 201
    return res.json()["event_id"]


def test_cors_headers_present_for_vite_origin(client: TestClient):
    res = client.options(
        "/events",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert res.status_code == 200
    assert res.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_full_event_to_export_workflow_and_versioning(client: TestClient):
    event_id = _create_sample_event(client)

    # Create tables
    t1 = client.post(
        f"/events/{event_id}/tables",
        json={"table_id": "T1", "table_name": "VIP 1", "capacity": 2, "zone": "VIP", "is_accessible": True},
    )
    t2 = client.post(
        f"/events/{event_id}/tables",
        json={"table_id": "T2", "table_name": "Warm 1", "capacity": 2, "zone": "Warm", "is_accessible": False},
    )
    assert t1.status_code == 201 and t2.status_code == 201

    # Import CSV guests
    csv_text = (
        "guest_id,name,group_id,relationship,is_elderly,wheelchair_accessible,vip_status,dietary_notes,attendance_status\n"
        "G1,Aarav Sharma,FAM1,Family,false,true,true,Vegetarian,confirmed\n"
        "G2,Meera Sharma,FAM1,Family,false,false,true,,confirmed\n"
        "G3,Harish Verma,FAM2,Family,true,false,false,,confirmed\n"
    )
    imp = client.post(f"/events/{event_id}/guests/import", json={"csv_content": csv_text})
    assert imp.status_code == 201
    assert imp.json()["imported_count"] == 3

    # Save constraints
    c_res = client.post(
        f"/events/{event_id}/constraints",
        json={"together": [["G1", "G2"]], "separate": [["G1", "G3"]], "preferred_zones": {"G3": ["Warm"]}},
    )
    assert c_res.status_code == 200

    # Generate v1
    gen1 = client.post(f"/events/{event_id}/generate")
    assert gen1.status_code == 200
    body1 = gen1.json()
    assert body1["status"] == "success"
    assert body1["arrangement_id"] == "ARR001"
    assert body1["version"] == 1
    assert body1["assigned_guests"] == 3
    assert body1["constraint_violations"] == 0

    # Generate v2
    gen2 = client.post(f"/events/{event_id}/generate")
    assert gen2.status_code == 200
    assert gen2.json()["arrangement_id"] == "ARR002"
    assert gen2.json()["version"] == 2

    # List arrangements & verify active is ARR002
    arrs = client.get(f"/events/{event_id}/arrangements")
    assert arrs.status_code == 200
    assert len(arrs.json()) == 2
    active = client.get(f"/events/{event_id}/arrangements/active")
    assert active.status_code == 200
    assert active.json()["arrangement"]["arrangement_id"] == "ARR002"

    # Switch back to ARR001
    act1 = client.put(f"/events/{event_id}/arrangements/ARR001/activate")
    assert act1.status_code == 200
    assert client.get(f"/events/{event_id}").json()["active_arrangement_id"] == "ARR001"

    # Validate active arrangement
    val = client.post(f"/events/{event_id}/validate")
    assert val.status_code == 200
    assert val.json()["is_valid"] is True

    # Export CSV
    exp = client.get(f"/events/{event_id}/export")
    assert exp.status_code == 200
    assert "text/csv" in exp.headers["content-type"]
    assert "Aarav Sharma" in exp.text
    assert "ARR001#G1" in exp.text


def test_manual_reassignment_blocks_hard_constraint_violations(client: TestClient):
    event_id = _create_sample_event(client)
    client.post(f"/events/{event_id}/tables", json={"table_id": "T1", "table_name": "Acc", "capacity": 2, "is_accessible": True})
    client.post(f"/events/{event_id}/tables", json={"table_id": "T2", "table_name": "NoAcc", "capacity": 1, "is_accessible": False})
    client.post(f"/events/{event_id}/guests", json={"guest_id": "G1", "name": "Wheelchair", "wheelchair_accessible": True})
    client.post(f"/events/{event_id}/guests", json={"guest_id": "G2", "name": "Guest 2"})
    client.post(f"/events/{event_id}/guests", json={"guest_id": "G3", "name": "Guest 3"})

    gen = client.post(f"/events/{event_id}/generate")
    assert gen.status_code == 200

    # G1 cannot be moved to non-accessible T2
    bad_move = client.put(
        f"/events/{event_id}/assignments/ARR001%23G1",
        json={"table_id": "T2"},
    )
    assert bad_move.status_code == 422
    assert "non-accessible" in bad_move.json()["detail"].lower()
    rules = {v["rule"] for v in bad_move.json()["details"]["violations"]}
    assert "accessibility_violation" in rules

    # T2 capacity is 1 (occupied by G2 or G3); moving G2 or G3 onto full T2 fails capacity
    assignments = {a["guest_id"]: a for a in client.get(f"/events/{event_id}/assignments").json()}
    t1_guest = next(gid for gid, a in assignments.items() if a["table_id"] == "T1" and gid != "G1")
    over_cap = client.put(
        f"/events/{event_id}/assignments/ARR001%23{t1_guest}",
        json={"table_id": "T2"},
    )
    assert over_cap.status_code == 422
    assert "capacity" in over_cap.json()["detail"].lower()


def test_csv_import_error_reporting(client: TestClient):
    event_id = _create_sample_event(client)
    client.post(f"/events/{event_id}/guests", json={"guest_id": "G1", "name": "Existing"})

    bad_csv = (
        "guest_id,name,is_elderly,attendance_status\n"
        "G1,,not_a_bool,maybe\n"
        "G2,Valid Person,true,confirmed\n"
    )
    res = client.post(f"/events/{event_id}/guests/import", json={"csv_content": bad_csv})
    assert res.status_code == 422
    assert len(res.json()["details"]) >= 3
    # Ensure partial bad import did not persist G2
    assert len(client.get(f"/events/{event_id}/guests").json()) == 1


def test_edge_cases_missing_conflicts_and_infeasible(client: TestClient):
    # Missing event -> 404
    assert client.get("/events/NOPE").status_code == 404

    event_id = _create_sample_event(client)
    # Empty event generation -> 422
    assert client.post(f"/events/{event_id}/generate").status_code == 422

    # Missing guest -> 404
    assert client.put(f"/events/{event_id}/guests/NOPE", json={"name": "X"}).status_code == 404

    # Contradictory constraints -> 422
    client.post(f"/events/{event_id}/guests", json={"guest_id": "G1", "name": "A"})
    client.post(f"/events/{event_id}/guests", json={"guest_id": "G2", "name": "B"})
    bad_c = client.post(
        f"/events/{event_id}/constraints",
        json={"together": [["G1", "G2"]], "separate": [["G1", "G2"]]},
    )
    assert bad_c.status_code == 422

    # Delete table with active assignments -> 409; reduce capacity below occupancy -> 422
    client.post(f"/events/{event_id}/tables", json={"table_id": "T1", "table_name": "T1", "capacity": 2, "is_accessible": True})
    assert client.post(f"/events/{event_id}/generate").status_code == 200
    assert client.delete(f"/events/{event_id}/tables/T1").status_code == 409
    assert client.put(f"/events/{event_id}/tables/T1", json={"capacity": 1}).status_code == 422

    # Missing arrangement activation -> 404
    assert client.put(f"/events/{event_id}/arrangements/ARR999/activate").status_code == 404


def test_sharma_wedding_csv_import_and_generate_via_api(client: TestClient):
    data = json.loads((SAMPLE_DIR / "sharma_wedding.json").read_text(encoding="utf-8"))
    csv_text = (SAMPLE_DIR / "sharma_wedding_guests.csv").read_text(encoding="utf-8")

    ev_res = client.post(
        "/events",
        json={
            "event_name": data["event_name"],
            "venue_name": data["venue_name"],
            "event_date": data["event_date"],
        },
    )
    assert ev_res.status_code == 201
    event_id = ev_res.json()["event_id"]

    for t in data["tables"]:
        r = client.post(f"/events/{event_id}/tables", json=t)
        assert r.status_code == 201

    imp = client.post(f"/events/{event_id}/guests/import", json={"csv_content": csv_text})
    assert imp.status_code == 201
    assert imp.json()["imported_count"] == 120

    c_res = client.post(f"/events/{event_id}/constraints", json=data["constraints"])
    assert c_res.status_code == 200

    gen = client.post(f"/events/{event_id}/generate")
    assert gen.status_code == 200
    body = gen.json()
    assert body["assigned_guests"] == 120
    assert body["unassigned_guests"] == 0
    assert body["constraint_violations"] == 0
