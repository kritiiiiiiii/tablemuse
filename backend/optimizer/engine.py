"""Deterministic constraint-aware heuristic seating optimization engine."""

from __future__ import annotations

from collections import defaultdict

from .assignment import unit_table_affinity
from .constraints import build_seating_units, detect_constraint_issues
from .scoring import compute_preference_score
from .types import (
    OptimizationResult,
    OptimizerConstraints,
    OptimizerGuest,
    OptimizerTable,
    ScoringWeights,
    SeatingUnit,
)
from .validation import validate_arrangement


def _is_unit_feasible_at_table(
    unit: SeatingUnit,
    table: OptimizerTable,
    table_occupancy: int,
    table_guest_ids: set[str],
) -> bool:
    if table_occupancy + unit.size > table.capacity:
        return False
    if unit.requires_accessible and not table.is_accessible:
        return False
    if unit.separate_peers & table_guest_ids:
        return False
    return True


def _greedy_place_units(
    ordered_units: list[SeatingUnit],
    tables: list[OptimizerTable],
    guest_map: dict[str, OptimizerGuest],
    constraints: OptimizerConstraints,
    weights: ScoringWeights,
) -> tuple[dict[str, str], list[SeatingUnit]]:
    """Place units greedily by highest feasible affinity with deterministic tie-breaking."""
    table_occupancy: dict[str, int] = {t.table_id: 0 for t in tables}
    table_guests: dict[str, list[OptimizerGuest]] = {t.table_id: [] for t in tables}
    table_guest_ids: dict[str, set[str]] = {t.table_id: set() for t in tables}
    unit_to_table: dict[str, str] = {}
    unplaced: list[SeatingUnit] = []

    sorted_tables = sorted(tables, key=lambda t: t.table_id)

    for unit in ordered_units:
        unit_guests = [guest_map[gid] for gid in unit.guest_ids]
        best_table: OptimizerTable | None = None
        best_key: tuple[float, int, str] | None = None

        for table in sorted_tables:
            occ = table_occupancy[table.table_id]
            if not _is_unit_feasible_at_table(
                unit, table, occ, table_guest_ids[table.table_id]
            ):
                continue
            affinity = unit_table_affinity(
                unit=unit,
                table=table,
                unit_guests=unit_guests,
                current_table_guests=table_guests[table.table_id],
                current_occupancy=occ,
                constraints=constraints,
                weights=weights,
            )
            remaining_after = table.capacity - (occ + unit.size)
            # Maximize affinity, then prefer tighter fit (-remaining_after), then smallest table_id
            candidate_key = (round(affinity, 6), -remaining_after, table.table_id)
            if (
                best_key is None
                or candidate_key[0] > best_key[0]
                or (candidate_key[0] == best_key[0] and candidate_key[1] > best_key[1])
                or (
                    candidate_key[0] == best_key[0]
                    and candidate_key[1] == best_key[1]
                    and candidate_key[2] < best_key[2]
                )
            ):
                best_key = candidate_key
                best_table = table

        if best_table is None:
            unplaced.append(unit)
        else:
            tid = best_table.table_id
            unit_to_table[unit.unit_id] = tid
            table_occupancy[tid] += unit.size
            table_guests[tid].extend(unit_guests)
            table_guest_ids[tid].update(unit.guest_ids)

    return unit_to_table, unplaced


def _unit_to_guest_mapping(
    units: list[SeatingUnit],
    unit_to_table: dict[str, str],
) -> dict[str, str]:
    mapping: dict[str, str] = {}
    for unit in units:
        tid = unit_to_table.get(unit.unit_id)
        if tid is not None:
            for gid in unit.guest_ids:
                mapping[gid] = tid
    return mapping


def _bounded_local_improvement(
    units: list[SeatingUnit],
    tables: list[OptimizerTable],
    confirmed_guests: list[OptimizerGuest],
    constraints: OptimizerConstraints,
    unit_to_table: dict[str, str],
    weights: ScoringWeights,
    max_iterations: int,
) -> dict[str, str]:
    """Perform bounded deterministic local moves and swaps to raise soft score.

    Uses local affinity delta filtering before evaluating the full normalized
    score so larger events (up to 400+ guests) stay fast and deterministic.
    """
    if len(tables) < 2 or len(units) < 2 or max_iterations <= 0:
        return unit_to_table

    guest_map = {g.guest_id: g for g in confirmed_guests}
    table_map = {t.table_id: t for t in tables}
    unit_map = {u.unit_id: u for u in units}
    sorted_units = sorted(units, key=lambda u: u.unit_id)
    sorted_tables = sorted(tables, key=lambda t: t.table_id)

    current_map = dict(unit_to_table)
    current_guest_map = _unit_to_guest_mapping(units, current_map)
    current_score, _ = compute_preference_score(
        confirmed_guests, tables, constraints, current_guest_map, weights
    )
    effective_iters = min(max_iterations, 30 if len(units) > 150 else max_iterations)

    for _ in range(effective_iters):
        improved = False

        table_occ: dict[str, int] = defaultdict(int)
        table_gids: dict[str, set[str]] = defaultdict(set)
        table_guests: dict[str, list[OptimizerGuest]] = defaultdict(list)
        for uid, tid in current_map.items():
            u = unit_map[uid]
            table_occ[tid] += u.size
            table_gids[tid].update(u.guest_ids)
            table_guests[tid].extend(guest_map[gid] for gid in u.guest_ids)

        # 1. Try single-unit relocations guided by local affinity improvement
        for unit in sorted_units:
            src_tid = current_map[unit.unit_id]
            unit_guests = [guest_map[gid] for gid in unit.guest_ids]
            src_others = [g for g in table_guests[src_tid] if g.guest_id not in unit.guest_ids]
            src_affinity = unit_table_affinity(
                unit=unit,
                table=table_map[src_tid],
                unit_guests=unit_guests,
                current_table_guests=src_others,
                current_occupancy=table_occ[src_tid] - unit.size,
                constraints=constraints,
                weights=weights,
            )

            best_dst: str | None = None
            best_affinity = src_affinity
            for dst_table in sorted_tables:
                dst_tid = dst_table.table_id
                if dst_tid == src_tid:
                    continue
                if not _is_unit_feasible_at_table(
                    unit, dst_table, table_occ[dst_tid], table_gids[dst_tid]
                ):
                    continue
                dst_affinity = unit_table_affinity(
                    unit=unit,
                    table=dst_table,
                    unit_guests=unit_guests,
                    current_table_guests=table_guests[dst_tid],
                    current_occupancy=table_occ[dst_tid],
                    constraints=constraints,
                    weights=weights,
                )
                if dst_affinity > best_affinity:
                    best_affinity = dst_affinity
                    best_dst = dst_tid

            if best_dst is not None:
                trial = dict(current_map)
                trial[unit.unit_id] = best_dst
                trial_score, _ = compute_preference_score(
                    confirmed_guests,
                    tables,
                    constraints,
                    _unit_to_guest_mapping(units, trial),
                    weights,
                )
                if trial_score > current_score:
                    current_map = trial
                    current_score = trial_score
                    improved = True
                    break

        if improved:
            continue

        # 2. Try bounded 1-for-1 unit swaps guided by combined affinity delta
        swap_candidates = sorted_units[:150]
        for i, u1 in enumerate(swap_candidates):
            t1_id = current_map[u1.unit_id]
            t1 = table_map[t1_id]
            u1_guests = [guest_map[gid] for gid in u1.guest_ids]
            t1_others = [g for g in table_guests[t1_id] if g.guest_id not in u1.guest_ids]
            base_u1 = unit_table_affinity(
                u1, t1, u1_guests, t1_others, table_occ[t1_id] - u1.size, constraints, weights
            )

            for u2 in swap_candidates[i + 1 :]:
                t2_id = current_map[u2.unit_id]
                if t1_id == t2_id:
                    continue
                t2 = table_map[t2_id]

                if u1.requires_accessible and not t2.is_accessible:
                    continue
                if u2.requires_accessible and not t1.is_accessible:
                    continue
                if table_occ[t1_id] - u1.size + u2.size > t1.capacity:
                    continue
                if table_occ[t2_id] - u2.size + u1.size > t2.capacity:
                    continue

                t1_remaining = table_gids[t1_id] - set(u1.guest_ids)
                t2_remaining = table_gids[t2_id] - set(u2.guest_ids)
                if (u2.separate_peers & t1_remaining) or (u1.separate_peers & t2_remaining):
                    continue

                u2_guests = [guest_map[gid] for gid in u2.guest_ids]
                t2_others = [g for g in table_guests[t2_id] if g.guest_id not in u2.guest_ids]
                base_u2 = unit_table_affinity(
                    u2, t2, u2_guests, t2_others, table_occ[t2_id] - u2.size, constraints, weights
                )
                new_u1 = unit_table_affinity(
                    u1, t2, u1_guests, t2_others, table_occ[t2_id] - u2.size, constraints, weights
                )
                new_u2 = unit_table_affinity(
                    u2, t1, u2_guests, t1_others, table_occ[t1_id] - u1.size, constraints, weights
                )
                if (new_u1 + new_u2) <= (base_u1 + base_u2):
                    continue

                trial = dict(current_map)
                trial[u1.unit_id] = t2_id
                trial[u2.unit_id] = t1_id
                trial_score, _ = compute_preference_score(
                    confirmed_guests,
                    tables,
                    constraints,
                    _unit_to_guest_mapping(units, trial),
                    weights,
                )
                if trial_score > current_score:
                    current_map = trial
                    current_score = trial_score
                    improved = True
                    break
            if improved:
                break

        if not improved:
            break

    return current_map


def generate_seating_arrangement(
    guests: list[OptimizerGuest],
    tables: list[OptimizerTable],
    constraints: OptimizerConstraints,
    weights: ScoringWeights | None = None,
    max_swap_iterations: int = 80,
) -> OptimizationResult:
    """Generate a deterministic, hard-constraint-valid seating arrangement."""
    w = weights or ScoringWeights()
    confirmed_guests = sorted(
        (g for g in guests if g.attendance_status == "confirmed"),
        key=lambda g: g.guest_id,
    )
    guest_map = {g.guest_id: g for g in confirmed_guests}

    if not confirmed_guests:
        validation = validate_arrangement(guests, tables, constraints, {}, w)
        return OptimizationResult(
            feasible=False,
            guest_to_table={},
            validation=validation,
            reasons=("Event has no confirmed guests to seat.",),
        )

    if not tables:
        validation = validate_arrangement(guests, tables, constraints, {}, w)
        return OptimizationResult(
            feasible=False,
            guest_to_table={},
            validation=validation,
            reasons=("Event has no tables configured.",),
        )

    # 1. Check structural constraint errors / contradictions
    constraint_issues = detect_constraint_issues(guests, constraints)
    if constraint_issues:
        validation = validate_arrangement(guests, tables, constraints, {}, w)
        return OptimizationResult(
            feasible=False,
            guest_to_table={},
            validation=validation,
            reasons=tuple(issue.message for issue in constraint_issues),
        )

    # 2. Check aggregate capacity and accessibility supply
    total_capacity = sum(t.capacity for t in tables)
    if len(confirmed_guests) > total_capacity:
        validation = validate_arrangement(guests, tables, constraints, {}, w)
        return OptimizationResult(
            feasible=False,
            guest_to_table={},
            validation=validation,
            reasons=(
                f"Confirmed guests ({len(confirmed_guests)}) exceed total table capacity ({total_capacity}).",
            ),
        )

    wheelchair_count = sum(1 for g in confirmed_guests if g.wheelchair_accessible)
    accessible_capacity = sum(t.capacity for t in tables if t.is_accessible)
    if wheelchair_count > accessible_capacity:
        validation = validate_arrangement(guests, tables, constraints, {}, w)
        return OptimizationResult(
            feasible=False,
            guest_to_table={},
            validation=validation,
            reasons=(
                f"Wheelchair users ({wheelchair_count}) exceed accessible seat capacity ({accessible_capacity}).",
            ),
        )

    # 3. Build merged seating units and verify individual unit feasibility
    units = build_seating_units(confirmed_guests, constraints)
    reasons: list[str] = []
    for unit in units:
        can_fit_any = any(
            t.capacity >= unit.size and (not unit.requires_accessible or t.is_accessible)
            for t in tables
        )
        if not can_fit_any:
            reasons.append(
                f"Seating unit {list(unit.guest_ids)} (size={unit.size}, accessible={unit.requires_accessible}) cannot fit at any available table."
            )

    if reasons:
        validation = validate_arrangement(guests, tables, constraints, {}, w)
        return OptimizationResult(
            feasible=False,
            guest_to_table={},
            validation=validation,
            reasons=tuple(reasons),
        )

    # 4. Sort units by constraint complexity and size (deterministic)
    def unit_priority(u: SeatingUnit) -> tuple[int, int, int, int, str]:
        constraint_degree = (
            len(u.separate_peers)
            + (2 if u.preferred_zones else 0)
            + (1 if u.has_vip else 0)
            + (1 if u.has_elderly else 0)
        )
        return (
            1 if u.requires_accessible else 0,
            u.size,
            constraint_degree,
            len(u.group_ids),
            # Negate tiebreak via reverse or sort key carefully below
            0,
        )

    ordered_units = sorted(
        units,
        key=lambda u: (
            -unit_priority(u)[0],
            -unit_priority(u)[1],
            -unit_priority(u)[2],
            -unit_priority(u)[3],
            u.unit_id,
        ),
    )

    # 5. Greedy allocation with bounded priority-escalation retries if fragmentation blocks a unit
    unit_to_table: dict[str, str] = {}
    unplaced: list[SeatingUnit] = []
    current_order = list(ordered_units)
    for _attempt in range(min(16, len(ordered_units) + 1)):
        unit_to_table, unplaced = _greedy_place_units(
            current_order, tables, guest_map, constraints, w
        )
        if not unplaced:
            break
        # Promote unplaced units to the front for next deterministic retry
        unplaced_ids = {u.unit_id for u in unplaced}
        current_order = [u for u in current_order if u.unit_id in unplaced_ids] + [
            u for u in current_order if u.unit_id not in unplaced_ids
        ]

    if unplaced:
        partial_guest_map = _unit_to_guest_mapping(units, unit_to_table)
        validation = validate_arrangement(guests, tables, constraints, partial_guest_map, w)
        unplaced_gids = [gid for u in unplaced for gid in u.guest_ids]
        return OptimizationResult(
            feasible=False,
            guest_to_table={},
            validation=validation,
            reasons=(
                f"Unable to place {len(unplaced)} seating unit(s) ({len(unplaced_gids)} guest(s)) without violating hard constraints.",
            ),
        )

    # 6. Bounded local improvement (swaps / moves)
    improved_unit_map = _bounded_local_improvement(
        units=units,
        tables=tables,
        confirmed_guests=confirmed_guests,
        constraints=constraints,
        unit_to_table=unit_to_table,
        weights=w,
        max_iterations=max_swap_iterations,
    )
    final_guest_map = _unit_to_guest_mapping(units, improved_unit_map)

    # 7. Final hard-constraint & preference validation
    validation = validate_arrangement(guests, tables, constraints, final_guest_map, w)
    if not validation.is_valid:
        return OptimizationResult(
            feasible=False,
            guest_to_table={},
            validation=validation,
            reasons=tuple(v.message for v in validation.violations),
        )

    return OptimizationResult(
        feasible=True,
        guest_to_table=final_guest_map,
        validation=validation,
        reasons=(),
    )
