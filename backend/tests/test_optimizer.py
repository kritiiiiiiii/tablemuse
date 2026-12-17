"""Unit and scale tests for the standalone seating optimizer."""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import pytest

from optimizer import (
    OptimizerConstraints,
    OptimizerGuest,
    OptimizerTable,
    ScoringWeights,
    generate_seating_arrangement,
    make_assignment_id,
    validate_arrangement,
)

SAMPLE_DIR = Path(__file__).resolve().parents[2] / "sample_data"


def test_optimizer_is_independent_of_fastapi_and_aws():
    # Ensure importing optimizer does not pull in fastapi or boto3
    before_modules = set(sys.modules.keys())
    assert "optimizer.engine" in before_modules
    for mod_name in ("optimizer.engine", "optimizer.constraints", "optimizer.scoring", "optimizer.validation"):
        mod = sys.modules[mod_name]
        source = Path(mod.__file__).read_text(encoding="utf-8")
        assert "fastapi" not in source
        assert "boto3" not in source
        assert "services" not in source


def test_deterministic_output():
    tables = [
        OptimizerTable("T1", "VIP 1", 4, "VIP", True),
        OptimizerTable("T2", "Warm 1", 4, "Warm", True),
        OptimizerTable("T3", "Standard 1", 4, "Standard", False),
    ]
    guests = [
        OptimizerGuest(f"G{i:02d}", f"Guest {i}", group_id="FAM-A" if i <= 3 else "FAM-B", is_elderly=(i == 4), vip_status=(i == 1), wheelchair_accessible=(i == 5))
        for i in range(1, 9)
    ]
    constraints = OptimizerConstraints(
        together=(("G01", "G02"),),
        separate=(("G01", "G06"),),
        preferred_zones={"G04": ("Warm",)},
    )

    r1 = generate_seating_arrangement(guests, tables, constraints)
    r2 = generate_seating_arrangement(guests, tables, constraints)

    assert r1.feasible is True
    assert r1.guest_to_table == r2.guest_to_table
    assert r1.validation.preference_score == r2.validation.preference_score


def test_declined_guests_are_excluded_from_seating():
    tables = [OptimizerTable("T1", "Table 1", 2, "Standard", True)]
    guests = [
        OptimizerGuest("G1", "Confirmed 1", attendance_status="confirmed"),
        OptimizerGuest("G2", "Confirmed 2", attendance_status="confirmed"),
        OptimizerGuest("G3", "Declined 3", attendance_status="declined"),
    ]
    res = generate_seating_arrangement(guests, tables, OptimizerConstraints())
    assert res.feasible is True
    assert set(res.guest_to_table.keys()) == {"G1", "G2"}
    assert res.validation.assigned_guests == 2
    assert res.validation.is_valid is True


def test_transitive_together_groups_merge_and_respect_constraints():
    tables = [
        OptimizerTable("T1", "Table 1", 4, "Standard", True),
        OptimizerTable("T2", "Table 2", 4, "Standard", False),
    ]
    guests = [
        OptimizerGuest("G1", "A"),
        OptimizerGuest("G2", "B"),
        OptimizerGuest("G3", "C", wheelchair_accessible=True),
        OptimizerGuest("G4", "D"),
    ]
    constraints = OptimizerConstraints(
        together=(("G1", "G2"), ("G2", "G3")),
        separate=(("G1", "G4"),),
    )
    res = generate_seating_arrangement(guests, tables, constraints)
    assert res.feasible is True
    assert res.guest_to_table["G1"] == res.guest_to_table["G2"] == res.guest_to_table["G3"] == "T1"
    assert res.guest_to_table["G4"] == "T2"


def test_validation_catches_all_hard_constraint_violations():
    tables = [
        OptimizerTable("T1", "Accessible", 1, "Standard", True),
        OptimizerTable("T2", "NonAccessible", 2, "Standard", False),
    ]
    guests = [
        OptimizerGuest("G1", "Wheelchair", wheelchair_accessible=True),
        OptimizerGuest("G2", "Guest 2"),
        OptimizerGuest("G3", "Guest 3"),
        OptimizerGuest("G4", "Declined", attendance_status="declined"),
    ]
    constraints = OptimizerConstraints(
        together=(("G2", "G3"),),
        separate=(("G1", "G2"),),
    )
    # Deliberately invalid assignments:
    # - G1 on non-accessible T2, shares with G2 (separate violation)
    # - G2 assigned twice (duplicate)
    # - G3 assigned to nonexistent T99
    # - G4 declined but assigned
    bad_pairs = [
        ("G1", "T2"),
        ("G2", "T2"),
        ("G2", "T1"),
        ("G3", "T99"),
        ("G4", "T1"),
    ]
    report = validate_arrangement(guests, tables, constraints, bad_pairs)
    assert report.is_valid is False
    rules = {v.rule for v in report.violations}
    assert "accessibility_violation" in rules
    assert "separate_violation" in rules
    assert "duplicate_assignment" in rules
    assert "nonexistent_table" in rules
    assert "non_confirmed_guest_assigned" in rules
    assert "together_violation" in rules


def test_configurable_scoring_weights():
    tables = [
        OptimizerTable("T1", "VIP Table", 2, "VIP", True),
        OptimizerTable("T2", "Warm Table", 2, "Warm", True),
    ]
    guests = [
        OptimizerGuest("G1", "VIP Guest", vip_status=True),
        OptimizerGuest("G2", "Elderly Guest", is_elderly=True),
    ]
    mapping = {"G1": "T1", "G2": "T2"}
    r_default = validate_arrangement(guests, tables, OptimizerConstraints(), mapping)
    r_custom = validate_arrangement(
        guests,
        tables,
        OptimizerConstraints(),
        mapping,
        weights=ScoringWeights(elderly_comfort=50, vip_zone=50, family_proximity=0, preferred_zone=0, table_utilization=0),
    )
    assert r_default.is_valid is True
    assert r_custom.preference_score == 100


def test_make_assignment_id_deterministic():
    assert make_assignment_id("ARR001", "G001") == "ARR001#G001"


def test_sharma_wedding_sample_dataset_is_feasible():
    data = json.loads((SAMPLE_DIR / "sharma_wedding.json").read_text(encoding="utf-8"))
    tables = [
        OptimizerTable(
            table_id=t["table_id"],
            table_name=t["table_name"],
            capacity=t["capacity"],
            zone=t["zone"],
            is_accessible=t["is_accessible"],
        )
        for t in data["tables"]
    ]
    guests = [
        OptimizerGuest(
            guest_id=g["guest_id"],
            name=g["name"],
            group_id=g["group_id"],
            relationship=g["relationship"],
            is_elderly=g["is_elderly"],
            wheelchair_accessible=g["wheelchair_accessible"],
            vip_status=g["vip_status"],
            attendance_status=g["attendance_status"],
        )
        for g in data["guests"]
    ]
    c = data["constraints"]
    constraints = OptimizerConstraints(
        together=tuple(tuple(grp) for grp in c["together"]),
        separate=tuple((p[0], p[1]) for p in c["separate"]),
        preferred_zones={k: tuple(v) for k, v in c["preferred_zones"].items()},
    )

    result = generate_seating_arrangement(guests, tables, constraints)
    assert result.feasible is True
    assert result.validation.is_valid is True
    assert result.validation.assigned_guests == 120
    assert result.validation.unassigned_guests == 0
    assert result.validation.constraint_violations == 0
    assert result.validation.preference_score >= 70


@pytest.mark.parametrize(
    "case_name",
    [
        "insufficient_capacity",
        "oversized_together_group",
        "contradictory_constraints",
        "no_accessible_table",
    ],
)
def test_infeasible_sample_cases_never_succeed(case_name: str):
    cases = json.loads((SAMPLE_DIR / "infeasible_cases.json").read_text(encoding="utf-8"))
    case = cases[case_name]
    tables = [
        OptimizerTable(
            table_id=t["table_id"],
            table_name=t["table_name"],
            capacity=t["capacity"],
            zone=t["zone"],
            is_accessible=t["is_accessible"],
        )
        for t in case["tables"]
    ]
    guests = [
        OptimizerGuest(
            guest_id=g["guest_id"],
            name=g["name"],
            wheelchair_accessible=g.get("wheelchair_accessible", False),
            attendance_status=g.get("attendance_status", "confirmed"),
        )
        for g in case["guests"]
    ]
    c = case["constraints"]
    constraints = OptimizerConstraints(
        together=tuple(tuple(grp) for grp in c["together"]),
        separate=tuple((p[0], p[1]) for p in c["separate"]),
        preferred_zones={k: tuple(v) for k, v in c["preferred_zones"].items()},
    )

    result = generate_seating_arrangement(guests, tables, constraints)
    assert result.feasible is False
    assert result.guest_to_table == {}
    assert len(result.reasons) >= 1


@pytest.mark.parametrize("guest_count", [20, 50, 100, 200, 400])
def test_progressive_scale_benchmarks(guest_count: int):
    num_tables = (guest_count // 10) + 2
    zones = ["VIP", "Warm", "Sheltered", "Standard"]
    tables = [
        OptimizerTable(
            table_id=f"T{i:03d}",
            table_name=f"Table {i}",
            capacity=10,
            zone=zones[i % len(zones)],
            is_accessible=(i % 3 == 0),
        )
        for i in range(1, num_tables + 1)
    ]
    guests = [
        OptimizerGuest(
            guest_id=f"G{i:03d}",
            name=f"Guest {i}",
            group_id=f"GRP-{i // 8}",
            is_elderly=(i % 7 == 0),
            wheelchair_accessible=(i % 25 == 0),
            vip_status=(i % 10 == 0),
        )
        for i in range(1, guest_count + 1)
    ]
    together = tuple((f"G{i:03d}", f"G{i+1:03d}") for i in range(1, guest_count, 12))
    separate = tuple((f"G{i:03d}", f"G{i+5:03d}") for i in range(2, guest_count - 5, 20))

    start = time.perf_counter()
    result = generate_seating_arrangement(
        guests, tables, OptimizerConstraints(together=together, separate=separate)
    )
    elapsed = time.perf_counter() - start

    assert result.feasible is True
    assert result.validation.is_valid is True
    assert result.validation.assigned_guests == guest_count
    assert elapsed < 5.0
