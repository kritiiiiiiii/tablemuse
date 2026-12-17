"""Constraint validation and seating-unit construction."""

from __future__ import annotations

from collections import defaultdict

from .types import (
    OptimizerConstraints,
    OptimizerGuest,
    OptimizerViolation,
    SeatingUnit,
)


def merge_together_components(
    confirmed_ids: list[str],
    together_groups: tuple[tuple[str, ...], ...],
) -> list[tuple[str, ...]]:
    """Merge overlapping together groups deterministically via union-find."""
    confirmed_set = set(confirmed_ids)
    parent: dict[str, str] = {gid: gid for gid in sorted(confirmed_ids)}

    def find(x: str) -> str:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a: str, b: str) -> None:
        ra, rb = find(a), find(b)
        if ra == rb:
            return
        # Deterministic root: lexicographically smaller ID
        if ra < rb:
            parent[rb] = ra
        else:
            parent[ra] = rb

    for group in together_groups:
        present = sorted(gid for gid in group if gid in confirmed_set)
        if len(present) < 2:
            continue
        first = present[0]
        for other in present[1:]:
            union(first, other)

    buckets: dict[str, list[str]] = defaultdict(list)
    for gid in sorted(confirmed_ids):
        buckets[find(gid)].append(gid)

    components = [tuple(sorted(members)) for members in buckets.values()]
    components.sort(key=lambda comp: comp[0])
    return components


def detect_constraint_issues(
    guests: list[OptimizerGuest],
    constraints: OptimizerConstraints,
) -> list[OptimizerViolation]:
    """Check constraints for unknown guests and together-vs-separate contradictions."""
    guest_map = {g.guest_id: g for g in guests}
    confirmed_ids = [g.guest_id for g in guests if g.attendance_status == "confirmed"]
    confirmed_set = set(confirmed_ids)
    violations: list[OptimizerViolation] = []

    for group in constraints.together:
        missing = [gid for gid in group if gid not in guest_map]
        if missing:
            violations.append(
                OptimizerViolation(
                    rule="unknown_guest_in_together",
                    message=f"Together constraint references unknown guest(s): {', '.join(missing)}.",
                    guest_ids=tuple(missing),
                )
            )

    for pair in constraints.separate:
        missing = [gid for gid in pair if gid not in guest_map]
        if missing:
            violations.append(
                OptimizerViolation(
                    rule="unknown_guest_in_separate",
                    message=f"Separate constraint references unknown guest(s): {', '.join(missing)}.",
                    guest_ids=tuple(missing),
                )
            )

    for gid in sorted(constraints.preferred_zones):
        if gid not in guest_map:
            violations.append(
                OptimizerViolation(
                    rule="unknown_guest_in_preferred_zones",
                    message=f"Preferred zone constraint references unknown guest: {gid}.",
                    guest_ids=(gid,),
                )
            )

    # Check direct and transitive contradictions between together and separate
    components = merge_together_components(confirmed_ids, constraints.together)
    guest_to_comp: dict[str, int] = {}
    for idx, comp in enumerate(components):
        for gid in comp:
            guest_to_comp[gid] = idx

    for a, b in constraints.separate:
        if a == b:
            violations.append(
                OptimizerViolation(
                    rule="self_separate_conflict",
                    message=f"Guest {a} cannot have a separate constraint with themselves.",
                    guest_ids=(a,),
                )
            )
        elif a in confirmed_set and b in confirmed_set and guest_to_comp.get(a) == guest_to_comp.get(b):
            violations.append(
                OptimizerViolation(
                    rule="contradictory_together_separate",
                    message=f"Guests {a} and {b} are required to sit both together and separately.",
                    guest_ids=(a, b),
                )
            )

    return violations


def build_seating_units(
    confirmed_guests: list[OptimizerGuest],
    constraints: OptimizerConstraints,
) -> list[SeatingUnit]:
    """Build atomic seating units from confirmed guests and merged together groups."""
    guest_map = {g.guest_id: g for g in confirmed_guests}
    confirmed_ids = sorted(guest_map.keys())
    components = merge_together_components(confirmed_ids, constraints.together)

    separate_map: dict[str, set[str]] = defaultdict(set)
    confirmed_set = set(confirmed_ids)
    for a, b in constraints.separate:
        if a in confirmed_set and b in confirmed_set:
            separate_map[a].add(b)
            separate_map[b].add(a)

    units: list[SeatingUnit] = []
    for comp in components:
        requires_accessible = any(guest_map[gid].wheelchair_accessible for gid in comp)
        has_elderly = any(guest_map[gid].is_elderly for gid in comp)
        has_vip = any(guest_map[gid].vip_status for gid in comp)
        group_ids = tuple(
            sorted({guest_map[gid].group_id for gid in comp if guest_map[gid].group_id})
        )
        pref_zones_list: list[str] = []
        for gid in comp:
            for z in constraints.preferred_zones.get(gid, ()):
                if z not in pref_zones_list:
                    pref_zones_list.append(z)

        peers: set[str] = set()
        for gid in comp:
            peers.update(separate_map.get(gid, set()))
        peers.difference_update(comp)

        units.append(
            SeatingUnit(
                unit_id=comp[0],
                guest_ids=comp,
                size=len(comp),
                requires_accessible=requires_accessible,
                has_elderly=has_elderly,
                has_vip=has_vip,
                group_ids=group_ids,
                preferred_zones=tuple(pref_zones_list),
                separate_peers=frozenset(peers),
            )
        )

    return units
