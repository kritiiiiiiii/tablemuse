"""Pure-Python domain structures for the standalone seating optimizer."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class OptimizerGuest:
    """Guest inputs consumed by the optimizer."""

    guest_id: str
    name: str
    group_id: str = ""
    relationship: str = ""
    is_elderly: bool = False
    wheelchair_accessible: bool = False
    vip_status: bool = False
    attendance_status: str = "confirmed"


@dataclass(frozen=True)
class OptimizerTable:
    """Table inputs consumed by the optimizer."""

    table_id: str
    table_name: str
    capacity: int
    zone: str = "Standard"
    is_accessible: bool = False


@dataclass(frozen=True)
class OptimizerConstraints:
    """Structured seating constraints."""

    together: tuple[tuple[str, ...], ...] = ()
    separate: tuple[tuple[str, str], ...] = ()
    preferred_zones: dict[str, tuple[str, ...]] = field(default_factory=dict)


@dataclass(frozen=True)
class ScoringWeights:
    """Configurable preference weights (normalized to 0-100)."""

    elderly_comfort: float = 30.0
    vip_zone: float = 25.0
    family_proximity: float = 20.0
    preferred_zone: float = 15.0
    table_utilization: float = 10.0


@dataclass(frozen=True)
class SeatingUnit:
    """Atomic group of guests that must be seated at the same table."""

    unit_id: str
    guest_ids: tuple[str, ...]
    size: int
    requires_accessible: bool
    has_elderly: bool
    has_vip: bool
    group_ids: tuple[str, ...]
    preferred_zones: tuple[str, ...]
    separate_peers: frozenset[str]


@dataclass(frozen=True)
class OptimizerViolation:
    """Structured hard-constraint violation."""

    rule: str
    message: str
    guest_ids: tuple[str, ...] = ()
    table_id: str | None = None


@dataclass(frozen=True)
class ValidationResult:
    """Complete validation and scoring report for an arrangement."""

    is_valid: bool
    total_guests: int
    confirmed_guests: int
    assigned_guests: int
    unassigned_guests: int
    total_tables: int
    total_capacity: int
    occupied_seats: int
    available_seats: int
    constraint_violations: int
    preference_score: int
    violations: tuple[OptimizerViolation, ...] = ()
    unassigned_guest_ids: tuple[str, ...] = ()
    score_breakdown: dict[str, float] = field(default_factory=dict)


@dataclass(frozen=True)
class OptimizationResult:
    """Result returned by the seating optimization engine."""

    feasible: bool
    guest_to_table: dict[str, str]
    validation: ValidationResult
    reasons: tuple[str, ...] = ()
