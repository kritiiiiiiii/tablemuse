"""Deterministic soft-preference scoring normalized to 0-100."""

from __future__ import annotations

from collections import defaultdict

from .types import (
    OptimizerConstraints,
    OptimizerGuest,
    OptimizerTable,
    ScoringWeights,
)


def compute_preference_score(
    confirmed_guests: list[OptimizerGuest],
    tables: list[OptimizerTable],
    constraints: OptimizerConstraints,
    guest_to_table: dict[str, str],
    weights: ScoringWeights | None = None,
) -> tuple[int, dict[str, float]]:
    """Compute normalized 0-100 soft preference score and per-criterion breakdown.

    Measures soft preference satisfaction only; hard constraint validity is
    evaluated independently.
    """
    w = weights or ScoringWeights()
    total_weight = (
        w.elderly_comfort
        + w.vip_zone
        + w.family_proximity
        + w.preferred_zone
        + w.table_utilization
    )
    if total_weight <= 0 or not confirmed_guests:
        return 0, {
            "elderly_comfort": 0.0,
            "vip_zone": 0.0,
            "family_proximity": 0.0,
            "preferred_zone": 0.0,
            "table_utilization": 0.0,
        }

    table_map = {t.table_id: t for t in tables}

    # 1. Elderly comfort: Warm or Sheltered gives 1.0, VIP gives 0.5, Standard gives 0.0
    elderly_guests = [g for g in confirmed_guests if g.is_elderly]
    if elderly_guests:
        elderly_points = 0.0
        for g in elderly_guests:
            table = table_map.get(guest_to_table.get(g.guest_id, ""))
            if table is None:
                continue
            if table.zone in ("Warm", "Sheltered"):
                elderly_points += 1.0
            elif table.zone == "VIP":
                elderly_points += 0.5
        elderly_ratio = elderly_points / len(elderly_guests)
    else:
        elderly_ratio = 1.0

    # 2. VIP zone preference
    vip_guests = [g for g in confirmed_guests if g.vip_status]
    if vip_guests:
        vip_satisfied = sum(
            1
            for g in vip_guests
            if (tbl := table_map.get(guest_to_table.get(g.guest_id, ""))) is not None
            and tbl.zone == "VIP"
        )
        vip_ratio = vip_satisfied / len(vip_guests)
    else:
        vip_ratio = 1.0

    # 3. Family/group proximity: fewer tables spanned per group -> higher score
    group_members: dict[str, list[str]] = defaultdict(list)
    for g in confirmed_guests:
        if g.group_id:
            group_members[g.group_id].append(g.guest_id)

    multi_groups = [members for members in group_members.values() if len(members) >= 2]
    if multi_groups:
        group_scores: list[float] = []
        for members in multi_groups:
            assigned_tables = [
                guest_to_table[gid] for gid in members if gid in guest_to_table
            ]
            if not assigned_tables:
                group_scores.append(0.0)
                continue
            unique_tables = len(set(assigned_tables))
            if len(assigned_tables) < len(members):
                # Penalize unassigned members proportionally
                coverage = len(assigned_tables) / len(members)
            else:
                coverage = 1.0
            cohesion = 1.0 - (unique_tables - 1) / max(1, len(members) - 1)
            group_scores.append(max(0.0, cohesion * coverage))
        family_ratio = sum(group_scores) / len(multi_groups)
    else:
        family_ratio = 1.0

    # 4. Preferred seating zone
    pref_entries = [
        (g.guest_id, constraints.preferred_zones[g.guest_id])
        for g in confirmed_guests
        if g.guest_id in constraints.preferred_zones
    ]
    if pref_entries:
        pref_hits = sum(
            1
            for gid, zones in pref_entries
            if (tbl := table_map.get(guest_to_table.get(gid, ""))) is not None
            and tbl.zone in zones
        )
        pref_ratio = pref_hits / len(pref_entries)
    else:
        pref_ratio = 1.0

    # 5. Table utilization across used tables
    occupancy: dict[str, int] = defaultdict(int)
    for tid in guest_to_table.values():
        if tid in table_map:
            occupancy[tid] += 1
    if occupancy:
        ratios = [
            min(1.0, count / table_map[tid].capacity)
            for tid, count in occupancy.items()
            if table_map[tid].capacity > 0
        ]
        util_ratio = sum(ratios) / len(ratios) if ratios else 0.0
    else:
        util_ratio = 0.0

    weighted_sum = (
        elderly_ratio * w.elderly_comfort
        + vip_ratio * w.vip_zone
        + family_ratio * w.family_proximity
        + pref_ratio * w.preferred_zone
        + util_ratio * w.table_utilization
    )
    normalized = int(round((weighted_sum / total_weight) * 100.0))
    normalized = max(0, min(100, normalized))

    breakdown = {
        "elderly_comfort": round(elderly_ratio * 100.0, 1),
        "vip_zone": round(vip_ratio * 100.0, 1),
        "family_proximity": round(family_ratio * 100.0, 1),
        "preferred_zone": round(pref_ratio * 100.0, 1),
        "table_utilization": round(util_ratio * 100.0, 1),
    }
    return normalized, breakdown
