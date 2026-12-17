"""Cross-stack end-to-end workflow verification for TableMuse.

Exercises the complete Sharma Wedding journey against real FastAPI routes
and LocalJsonRepository persistence across simulated application restarts.
"""

from __future__ import annotations

import csv
import io
import json
import sys
from pathlib import Path

from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
SAMPLE_DIR = ROOT_DIR / "sample_data"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from main import app  # noqa: E402
from services import LocalJsonRepository, get_repository  # noqa: E402


def test_end_to_end_sharma_wedding_workflow_with_restart_persistence(tmp_path: Path):
    data = json.loads((SAMPLE_DIR / "sharma_wedding.json").read_text(encoding="utf-8"))
    csv_text = (SAMPLE_DIR / "sharma_wedding_guests.csv").read_text(encoding="utf-8")

    # Session 1: Create event, import 120 guests, configure 14 tables, generate & edit
    repo1 = LocalJsonRepository(tmp_path)
    app.dependency_overrides[get_repository] = lambda: repo1
    try:
        with TestClient(app) as client:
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

            for table in data["tables"]:
                assert client.post(f"/events/{event_id}/tables", json=table).status_code == 201

            imp = client.post(f"/events/{event_id}/guests/import", json={"csv_content": csv_text})
            assert imp.status_code == 201
            assert imp.json()["imported_count"] == 120

            assert (
                client.post(f"/events/{event_id}/constraints", json=data["constraints"]).status_code
                == 200
            )

            gen1 = client.post(f"/events/{event_id}/generate")
            assert gen1.status_code == 200
            g1_body = gen1.json()
            assert g1_body["arrangement_id"] == "ARR001"
            assert g1_body["assigned_guests"] == 120
            assert g1_body["constraint_violations"] == 0

            # Generate v2
            gen2 = client.post(f"/events/{event_id}/generate")
            assert gen2.status_code == 200
            assert gen2.json()["arrangement_id"] == "ARR002"

            # Attempt invalid move (wheelchair user G005 -> non-accessible table T02)
            bad_move = client.put(
                f"/events/{event_id}/assignments/ARR002%23G005",
                json={"table_id": "T02", "arrangement_id": "ARR002"},
            )
            assert bad_move.status_code == 422

            # Switch active arrangement back to ARR001
            act1 = client.put(f"/events/{event_id}/arrangements/ARR001/activate")
            assert act1.status_code == 200
    finally:
        app.dependency_overrides.clear()

    # Session 2 (simulated restart): Fresh repository reading same JSON store
    repo2 = LocalJsonRepository(tmp_path)
    app.dependency_overrides[get_repository] = lambda: repo2
    try:
        with TestClient(app) as client:
            ev_loaded = client.get(f"/events/{event_id}")
            assert ev_loaded.status_code == 200
            assert ev_loaded.json()["active_arrangement_id"] == "ARR001"
            assert ev_loaded.json()["total_guests"] == 120

            val = client.post(f"/events/{event_id}/validate")
            assert val.status_code == 200
            assert val.json()["is_valid"] is True
            assert val.json()["assigned_guests"] == 120

            exp = client.get(f"/events/{event_id}/export")
            assert exp.status_code == 200
            rows = list(csv.DictReader(io.StringIO(exp.text)))
            assert len(rows) == 120
            assert all(row["arrangement_id"] == "ARR001" for row in rows)
    finally:
        app.dependency_overrides.clear()
