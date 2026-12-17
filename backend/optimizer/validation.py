"""Complete arrangement validation against all hard seating constraints."""

from __future__ import annotations

from collections import defaultdict

from .scoring import compute_preference_score
from .types import (
    OptimizerConstraints,
    OptimizerGuest,
    OptimizerTable,
    OptimizerViolation,
    ScoringWeights,
    ValidationResult,
)


def validate_arrangement(
    guests: list[OptimizerGuest],
    tables: list[OptimizerTable],
    constraints: OptimizerConstraints,
    assignments: list[tuple[str, str]] | dict[str, str],
    weights: ScoringWeights | None = None,
) -> ValidationResult:
    """Validate an arrangement against all 8 hard constraints and score soft preferences.

    Accepts either a list of ``(guest_id, table_id)`` pairs (so duplicate guest
    assignments can be detected) or a ``{guest_id: table_id}`` mapping.
    """
    guest_map = {g.guest_id: g for g in guests}
    table_map = {t.table_id: t for t in tables}
    confirmed_guests = [g for g in guests if g.attendance_status == "confirmed"]
    confirmed_ids = {g.guest_id for g in confirmed_guests}

    if isinstance(assignments, dict):
        pairs = list(assignments.items())
    else:
        pairs = list(assignments)

    violations: list[OptimizerViolation] = []
    guest_to_table: dict[str, str] = {}
    guest_counts: dict[str, int] = defaultdict(int)

    for gid, tid in pairs:
        guest_counts[gid] += 1
        if gid not in guest_to_table:
            guest_to_table[gid] = tid

        if gid not in guest_map:
            violations.append(
                OptimizerViolation(
                    rule="unknown_guest_assigned",
                    message=f"Assignment references unknown guest '{gid}'.",
                    guest_ids=(gid,),
                    table_id=tid,
                )
            )
            continue

        if guest_map[gid].attendance_status != "confirmed":
            violations.append(
                OptimizerViolation(
                    rule="non_confirmed_guest_assigned",
                    message=f"Guest '{gid}' has attendance_status '{guest_map[gid].attendance_status}' and cannot be seated.",
                    guest_ids=(gid,),
                    table_id=tid,
                )
            )

        if tid not in table_map:
            violations.append(
                OptimizerViolation(
                    rule="nonexistent_table",
                    message=f"Guest '{gid}' is assigned to nonexistent table '{tid}'.",
                    guest_ids=(gid,),
                    table_id=tid,
                )
            )

    # Hard constraint 7: No guest has duplicate active assignments
    for gid, count in sorted(guest_counts.items()):
        if count > 1:
            violations.append(
                OptimizerViolation(
                    rule="duplicate_assignment",
                    message=f"Guest '{gid}' has {count} active assignments in this arrangement.",
                    guest_ids=(gid,),
                )
            )

    # Hard constraint 1: Every confirmed guest must be assigned once
    unassigned_guest_ids = tuple(
        sorted(gid for gid in confirmed_ids if gid not in guest_to_table)
    )
    if unassigned_guest_ids:
        violations.append(
            OptimizerViolation(
                rule="unassigned_confirmed_guests",
                message=f"{len(unassigned_guest_ids)} confirmed guest(s) are unassigned.",
                guest_ids=unassigned_guest_ids,
            )
        )

    # Hard constraint 2: Table capacity must never be exceeded
    table_guests: dict[str, list[str]] = defaultdict(list)
    for gid, tid in pairs:
        if tid in table_map:
            table_guests[tid].append(gid)

    for tid in sorted(table_guests):
        assigned = table_guests[tid]
        table = table_map[tid]
        if len(assigned) > table.capacity:
            violations.append(
                OptimizerViolation(
                    rule="capacity_exceeded",
                    message=f"Table '{table.table_name}' ({tid}) has {len(assigned)} guests exceeding capacity {table.capacity}.",
                    guest_ids=tuple(sorted(assigned)),
                    table_id=tid,
                )
            )

    # Hard constraint 5: Wheelchair users must be allocated to accessible tables
    for gid in sorted(confirmed_ids):
        guest = guest_map[gid]
        tid = guest_to_table.get(gid)
        if guest.wheelchair_accessible and tid in table_map and not table_map[tid].is_accessible:
            violations.append(
                OptimizerViolation(
                    rule="accessibility_violation",
                    message=f"Wheelchair user '{guest.name}' ({gid}) is assigned to non-accessible table '{table_map[tid].table_name}' ({tid}).",
                    guest_ids=(gid,),
                    table_id=tid,
                )
            )

    # Hard constraint 3: Together groups must share a table
    for group in constraints.together:
        active_members = [gid for gid in group if gid in confirmed_ids]
        assigned_tables = {guest_to_table[gid] for gid in active_members if gid in guest_to_table}
        if len(active_members) >= 2 and len(assigned_tables) > 1:
            violations.append(
                OptimizerViolation(
                    rule="together_violation",
                    message=f"Guests in together group {active_members} are split across multiple tables.",
                    guest_ids=tuple(active_members),
                )
            )

    # Hard constraint 4: Separate pairs must never share a table
    for a, b in constraints.separate:
        if a in guest_to_table and b in guest_to_table and guest_to_table[a] == guest_to_table[b]:
            tid = guest_to_table[a]
            violations.append(
                OptimizerViolation(
                    rule="separate_violation",
                    message=f"Guests '{a}' and '{b}' must sit separately but share table '{tid}'.",
                    guest_ids=(a, b),
                    table_id=tid,
                )
            )

    total_capacity = sum(t.capacity for t in tables)
    valid_assigned = sum(
        1 for gid, tid in guest_to_table.items() if gid in confirmed_ids and tid in table_map
    )
    occupied_seats = sum(len(glist) for glist in table_guests.values())
    score, breakdown = compute_preference_score(
        confirmed_guests=confirmed_guests,
        tables=tables,
        constraints=constraints,
        guest_to_table=guest_to_table,
        weights=weights,
    )

    return ValidationResult(
        is_valid=len(violations) == 0,
        total_guests=len(guests),
        confirmed_guests=len(confirmed_guests),
        assigned_guests=valid_assigned,
        unassigned_guests=len(unassigned_guest_ids),
        total_tables=len(tables),
        total_capacity=total_capacity,
        occupied_seats=occupied_seats,
        available_seats=max(0, total_capacity - occupied_seats),
        constraint_violations=len(violations),
        preference_score=score,
        violations=tuple(violations),
        unassigned_guest_ids=unassigned_guest_ids,
        score_breakdown=breakdown,
    )
