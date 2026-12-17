"""Deterministic assignment ID and placement helpers."""

from __future__ import annotations

from .types import (
    OptimizerConstraints,
    OptimizerGuest,
    OptimizerTable,
    ScoringWeights,
    SeatingUnit,
)


def make_assignment_id(arrangement_id: str, guest_id: str) -> str:
    """Create deterministic composite assignment identifier (ARR#GUEST)."""
    return f"{arrangement_id}#{guest_id}"


def unit_table_affinity(
    unit: SeatingUnit,
    table: OptimizerTable,
    unit_guests: list[OptimizerGuest],
    current_table_guests: list[OptimizerGuest],
    current_occupancy: int,
    constraints: OptimizerConstraints,
    weights: ScoringWeights,
) -> float:
    """Score local affinity of placing a unit at a candidate table."""
    score = 0.0

    # Elderly comfort
    if unit.has_elderly:
        elderly_count = sum(1 for g in unit_guests if g.is_elderly)
        if table.zone in ("Warm", "Sheltered"):
            score += weights.elderly_comfort * elderly_count
        elif table.zone == "VIP":
            score += 0.4 * weights.elderly_comfort * elderly_count

    # VIP preference
    if unit.has_vip:
        vip_count = sum(1 for g in unit_guests if g.vip_status)
        if table.zone == "VIP":
            score += weights.vip_zone * vip_count
    elif table.zone == "VIP":
        # Preserve VIP tables for VIP units when possible
        score -= 0.25 * weights.vip_zone * unit.size

    # Preferred zone match
    for g in unit_guests:
        prefs = constraints.preferred_zones.get(g.guest_id)
        if prefs:
            if table.zone in prefs:
                score += weights.preferred_zone
            else:
                score -= 0.2 * weights.preferred_zone

    # Family/group proximity with guests already seated at this table
    if current_table_guests and unit.group_ids:
        existing_groups = {g.group_id for g in current_table_guests if g.group_id}
        shared_groups = sum(
            1 for g in unit_guests if g.group_id and g.group_id in existing_groups
        )
        score += weights.family_proximity * shared_groups

    # Accessible table preservation: slight penalty if non-wheelchair unit takes accessible table
    if table.is_accessible and not unit.requires_accessible:
        score -= 2.0

    # Utilization preference: reward compact packing without overflowing
    new_fill = (current_occupancy + unit.size) / max(1, table.capacity)
    score += weights.table_utilization * new_fill

    return score
