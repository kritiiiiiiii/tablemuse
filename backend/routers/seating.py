"""Seating constraints, generation, validation, assignment, and export endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Response

from models.arrangements import (
    Assignment,
    AssignmentReassignRequest,
    GenerateRequest,
    GenerateResponse,
    ValidationReport,
)
from models.events import ConstraintsPayload, Event
from services import EventRepository, SeatingService, get_repository, get_seating_service
from services.csv_service import export_arrangement_to_csv

router = APIRouter(prefix="/events/{event_id}", tags=["seating"])


@router.post("/constraints", response_model=Event)
def save_constraints(
    event_id: str,
    payload: ConstraintsPayload,
    service: SeatingService = Depends(get_seating_service),
) -> Event:
    return service.save_constraints(event_id, payload)


@router.post("/generate", response_model=GenerateResponse)
def generate_seating(
    event_id: str,
    payload: GenerateRequest | None = None,
    service: SeatingService = Depends(get_seating_service),
) -> GenerateResponse:
    req = payload or GenerateRequest()
    return service.generate_arrangement(event_id, req)


@router.get("/assignments", response_model=list[Assignment])
def get_assignments(
    event_id: str,
    arrangement_id: str | None = Query(default=None),
    service: SeatingService = Depends(get_seating_service),
) -> list[Assignment]:
    return service.get_assignments(event_id, arrangement_id)


@router.post("/validate", response_model=ValidationReport)
def validate_seating(
    event_id: str,
    arrangement_id: str | None = Query(default=None),
    service: SeatingService = Depends(get_seating_service),
) -> ValidationReport:
    return service.validate_event_arrangement(event_id, arrangement_id)


@router.put("/assignments/{assignment_id:path}", response_model=Assignment)
def reassign_assignment(
    event_id: str,
    assignment_id: str,
    payload: AssignmentReassignRequest,
    service: SeatingService = Depends(get_seating_service),
) -> Assignment:
    return service.reassign_guest(event_id, assignment_id, payload)


@router.get("/export")
def export_seating_csv(
    event_id: str,
    arrangement_id: str | None = Query(default=None),
    repo: EventRepository = Depends(get_repository),
    service: SeatingService = Depends(get_seating_service),
) -> Response:
    event = repo.get_event(event_id)
    target_id = service.resolve_arrangement_id(event_id, arrangement_id)
    arrangement = repo.get_arrangement(event_id, target_id)
    assignments = repo.list_assignments(event_id, target_id)
    guests = repo.list_guests(event_id)
    tables = repo.list_tables(event_id)

    csv_text = export_arrangement_to_csv(event, arrangement, assignments, guests, tables)
    filename = f"{event_id}_{target_id}_seating.csv"
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
