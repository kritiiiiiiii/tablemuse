"""Application service orchestrating seating generation, validation, and versioning."""

from __future__ import annotations

from models.arrangements import (
    Arrangement,
    ArrangementDetailResponse,
    Assignment,
    AssignmentReassignRequest,
    GenerateRequest,
    GenerateResponse,
    ScoringWeightsInput,
    ValidationReport,
    ViolationDetail,
)
from models.events import ConstraintsPayload, Event, EventUpdate, utc_now_iso
from models.guests import Guest
from models.tables import Table, TableUpdate
from optimizer import (
    OptimizerConstraints,
    OptimizerGuest,
    OptimizerTable,
    ScoringWeights,
    ValidationResult,
    generate_seating_arrangement,
    make_assignment_id,
    validate_arrangement,
)
from optimizer.constraints import detect_constraint_issues

from .repository import ConflictError, EventRepository, NotFoundError, ValidationServiceError


def _to_optimizer_guests(guests: list[Guest]) -> list[OptimizerGuest]:
    return [
        OptimizerGuest(
            guest_id=g.guest_id,
            name=g.name,
            group_id=g.group_id,
            relationship=g.relationship,
            is_elderly=g.is_elderly,
            wheelchair_accessible=g.wheelchair_accessible,
            vip_status=g.vip_status,
            attendance_status=g.attendance_status,
        )
        for g in guests
    ]


def _to_optimizer_tables(tables: list[Table]) -> list[OptimizerTable]:
    return [
        OptimizerTable(
            table_id=t.table_id,
            table_name=t.table_name,
            capacity=t.capacity,
            zone=t.zone,
            is_accessible=t.is_accessible,
        )
        for t in tables
    ]


def _to_optimizer_constraints(constraints: ConstraintsPayload) -> OptimizerConstraints:
    return OptimizerConstraints(
        together=tuple(tuple(group) for group in constraints.together),
        separate=tuple((pair[0], pair[1]) for pair in constraints.separate),
        preferred_zones={
            gid: tuple(zones) for gid, zones in constraints.preferred_zones.items()
        },
    )


def _to_scoring_weights(weights: ScoringWeightsInput | None) -> ScoringWeights:
    if weights is None:
        return ScoringWeights()
    return ScoringWeights(
        elderly_comfort=weights.elderly_comfort,
        vip_zone=weights.vip_zone,
        family_proximity=weights.family_proximity,
        preferred_zone=weights.preferred_zone,
        table_utilization=weights.table_utilization,
    )


def _to_validation_report(res: ValidationResult) -> ValidationReport:
    return ValidationReport(
        is_valid=res.is_valid,
        total_guests=res.total_guests,
        confirmed_guests=res.confirmed_guests,
        assigned_guests=res.assigned_guests,
        unassigned_guests=res.unassigned_guests,
        total_tables=res.total_tables,
        total_capacity=res.total_capacity,
        occupied_seats=res.occupied_seats,
        available_seats=res.available_seats,
        constraint_violations=res.constraint_violations,
        preference_score=res.preference_score,
        violations=[
            ViolationDetail(
                rule=v.rule,
                message=v.message,
                guest_ids=list(v.guest_ids),
                table_id=v.table_id,
            )
            for v in res.violations
        ],
        unassigned_guest_ids=list(res.unassigned_guest_ids),
        score_breakdown=res.score_breakdown,
    )


class SeatingService:
    """High-level orchestration layer between FastAPI routers, repository, and optimizer."""

    def __init__(self, repo: EventRepository) -> None:
        self.repo = repo

    def save_constraints(self, event_id: str, constraints: ConstraintsPayload) -> Event:
        self.repo.get_event(event_id)
        guests = self.repo.list_guests(event_id)
        issues = detect_constraint_issues(
            _to_optimizer_guests(guests),
            _to_optimizer_constraints(constraints),
        )
        if issues:
            raise ValidationServiceError(
                "Invalid or contradictory seating constraints.",
                details=[
                    ViolationDetail(
                        rule=i.rule,
                        message=i.message,
                        guest_ids=list(i.guest_ids),
                        table_id=i.table_id,
                    ).model_dump()
                    for i in issues
                ],
            )
        return self.repo.update_event(event_id, EventUpdate(constraints=constraints))

    def generate_arrangement(self, event_id: str, req: GenerateRequest) -> GenerateResponse:
        event = self.repo.get_event(event_id)
        guests = self.repo.list_guests(event_id)
        tables = self.repo.list_tables(event_id)
        weights = _to_scoring_weights(req.weights)

        result = generate_seating_arrangement(
            guests=_to_optimizer_guests(guests),
            tables=_to_optimizer_tables(tables),
            constraints=_to_optimizer_constraints(event.constraints),
            weights=weights,
        )
        report = _to_validation_report(result.validation)

        if not result.feasible or not report.is_valid:
            raise ValidationServiceError(
                "; ".join(result.reasons) or "Seating configuration is infeasible.",
                details=report.model_dump(),
            )

        existing = self.repo.list_arrangements(event_id)
        next_version = max((a.version for a in existing), default=0) + 1
        arrangement_id = f"ARR{next_version:03d}"
        now = utc_now_iso()
        tables_used = len(set(result.guest_to_table.values()))

        arrangement = Arrangement(
            arrangement_id=arrangement_id,
            event_id=event_id,
            version=next_version,
            status="valid",
            preference_score=report.preference_score,
            total_guests=report.confirmed_guests,
            assigned_guests=report.assigned_guests,
            unassigned_guests=report.unassigned_guests,
            constraint_violations=report.constraint_violations,
            tables_used=tables_used,
            created_at=now,
            updated_at=now,
            validation_summary=report.model_dump(),
        )
        assignments = [
            Assignment(
                assignment_id=make_assignment_id(arrangement_id, gid),
                event_id=event_id,
                arrangement_id=arrangement_id,
                guest_id=gid,
                table_id=tid,
                assigned_at=now,
            )
            for gid, tid in sorted(result.guest_to_table.items())
        ]

        self.repo.create_arrangement(arrangement)
        saved_assignments = self.repo.save_assignments(event_id, arrangement_id, assignments)
        if req.activate or event.active_arrangement_id is None:
            self.repo.set_active_arrangement(event_id, arrangement_id)

        return GenerateResponse(
            status="success",
            arrangement_id=arrangement_id,
            version=next_version,
            total_guests=report.confirmed_guests,
            assigned_guests=report.assigned_guests,
            unassigned_guests=report.unassigned_guests,
            constraint_violations=report.constraint_violations,
            preference_score=report.preference_score,
            tables_used=tables_used,
            assignments=saved_assignments,
            validation=report,
        )

    def resolve_arrangement_id(self, event_id: str, arrangement_id: str | None) -> str:
        event = self.repo.get_event(event_id)
        target_id = arrangement_id or event.active_arrangement_id
        if not target_id:
            raise NotFoundError(f"Event '{event_id}' has no active seating arrangement.")
        self.repo.get_arrangement(event_id, target_id)
        return target_id

    def get_assignments(
        self, event_id: str, arrangement_id: str | None = None
    ) -> list[Assignment]:
        target_id = self.resolve_arrangement_id(event_id, arrangement_id)
        return self.repo.list_assignments(event_id, target_id)

    def validate_event_arrangement(
        self, event_id: str, arrangement_id: str | None = None
    ) -> ValidationReport:
        event = self.repo.get_event(event_id)
        target_id = self.resolve_arrangement_id(event_id, arrangement_id)
        guests = self.repo.list_guests(event_id)
        tables = self.repo.list_tables(event_id)
        assignments = self.repo.list_assignments(event_id, target_id)

        res = validate_arrangement(
            guests=_to_optimizer_guests(guests),
            tables=_to_optimizer_tables(tables),
            constraints=_to_optimizer_constraints(event.constraints),
            assignments=[(a.guest_id, a.table_id) for a in assignments],
        )
        return _to_validation_report(res)

    def reassign_guest(
        self, event_id: str, assignment_id: str, req: AssignmentReassignRequest
    ) -> Assignment:
        event = self.repo.get_event(event_id)
        current = self.repo.get_assignment(event_id, assignment_id)
        if req.arrangement_id and req.arrangement_id != current.arrangement_id:
            raise ValidationServiceError(
                f"Assignment '{assignment_id}' does not belong to arrangement '{req.arrangement_id}'."
            )
        target_table = self.repo.get_table(event_id, req.table_id)
        arrangement = self.repo.get_arrangement(event_id, current.arrangement_id)

        guests = self.repo.list_guests(event_id)
        tables = self.repo.list_tables(event_id)
        all_assignments = self.repo.list_assignments(event_id, current.arrangement_id)

        proposed_pairs = [
            (a.guest_id, target_table.table_id if a.assignment_id == assignment_id else a.table_id)
            for a in all_assignments
        ]
        res = validate_arrangement(
            guests=_to_optimizer_guests(guests),
            tables=_to_optimizer_tables(tables),
            constraints=_to_optimizer_constraints(event.constraints),
            assignments=proposed_pairs,
        )
        report = _to_validation_report(res)
        if not report.is_valid:
            messages = "; ".join(v.message for v in report.violations)
            raise ValidationServiceError(
                f"Manual reassignment rejected: {messages}",
                details=report.model_dump(),
            )

        now = utc_now_iso()
        updated_assignment = current.model_copy(
            update={"table_id": target_table.table_id, "assigned_at": now}
        )
        self.repo.update_assignment(updated_assignment)

        tables_used = len({tid for _, tid in proposed_pairs})
        updated_arrangement = arrangement.model_copy(
            update={
                "status": "valid",
                "preference_score": report.preference_score,
                "tables_used": tables_used,
                "updated_at": now,
                "validation_summary": report.model_dump(),
            }
        )
        self.repo.update_arrangement(updated_arrangement)
        return updated_assignment

    def get_arrangement_detail(
        self, event_id: str, arrangement_id: str
    ) -> ArrangementDetailResponse:
        arrangement = self.repo.get_arrangement(event_id, arrangement_id)
        assignments = self.repo.list_assignments(event_id, arrangement_id)
        return ArrangementDetailResponse(arrangement=arrangement, assignments=assignments)

    def activate_arrangement(self, event_id: str, arrangement_id: str) -> Arrangement:
        arrangement = self.repo.get_arrangement(event_id, arrangement_id)
        report = self.validate_event_arrangement(event_id, arrangement_id)
        if not report.is_valid:
            raise ValidationServiceError(
                f"Cannot activate arrangement '{arrangement_id}' because it currently fails hard constraints.",
                details=report.model_dump(),
            )
        self.repo.set_active_arrangement(event_id, arrangement_id)
        updated = arrangement.model_copy(
            update={
                "status": "valid",
                "preference_score": report.preference_score,
                "updated_at": utc_now_iso(),
                "validation_summary": report.model_dump(),
            }
        )
        return self.repo.update_arrangement(updated)

    def delete_table_safely(self, event_id: str, table_id: str) -> None:
        event = self.repo.get_event(event_id)
        self.repo.get_table(event_id, table_id)
        if event.active_arrangement_id:
            active_assigns = self.repo.list_assignments(
                event_id, event.active_arrangement_id
            )
            occupants = [a.guest_id for a in active_assigns if a.table_id == table_id]
            if occupants:
                raise ConflictError(
                    f"Cannot delete table '{table_id}' because {len(occupants)} guest(s) are assigned to it in active arrangement '{event.active_arrangement_id}'."
                )
        self.repo.delete_table(event_id, table_id)

    def update_table_safely(
        self, event_id: str, table_id: str, payload: TableUpdate
    ) -> Table:
        event = self.repo.get_event(event_id)
        existing = self.repo.get_table(event_id, table_id)
        if event.active_arrangement_id and payload.capacity is not None:
            active_assigns = self.repo.list_assignments(
                event_id, event.active_arrangement_id
            )
            occupants = [a.guest_id for a in active_assigns if a.table_id == table_id]
            if payload.capacity < len(occupants):
                raise ValidationServiceError(
                    f"Cannot reduce capacity of table '{existing.table_name}' to {payload.capacity} while {len(occupants)} guest(s) are seated there."
                )
        return self.repo.update_table(event_id, table_id, payload)

    def delete_guest_safely(self, event_id: str, guest_id: str) -> None:
        event = self.repo.get_event(event_id)
        self.repo.get_guest(event_id, guest_id)
        self.repo.delete_guest_assignments(event_id, guest_id)
        self.repo.delete_guest(event_id, guest_id)

        # Clean up any references to the deleted guest in event constraints
        new_together = [
            [g for g in group if g != guest_id]
            for group in event.constraints.together
        ]
        new_together = [g for g in new_together if len(g) >= 2]
        new_separate = [
            pair for pair in event.constraints.separate if guest_id not in pair
        ]
        new_prefs = {
            gid: zones
            for gid, zones in event.constraints.preferred_zones.items()
            if gid != guest_id
        }
        cleaned_constraints = ConstraintsPayload(
            together=new_together,
            separate=new_separate,
            preferred_zones=new_prefs,
        )
        if cleaned_constraints != event.constraints:
            self.repo.update_event(event_id, EventUpdate(constraints=cleaned_constraints))
