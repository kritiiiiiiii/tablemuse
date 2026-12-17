"""Guest CRUD and CSV import endpoints."""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends, Query, Request, Response, status
from pydantic import ValidationError

from models.guests import CsvImportResult, Guest, GuestCreate, GuestUpdate
from services import (
    EventRepository,
    SeatingService,
    ValidationServiceError,
    get_repository,
    get_seating_service,
)
from services.csv_service import parse_guests_csv

router = APIRouter(prefix="/events/{event_id}/guests", tags=["guests"])


@router.post("", response_model=Guest, status_code=status.HTTP_201_CREATED)
def create_guest(
    event_id: str,
    payload: GuestCreate,
    repo: EventRepository = Depends(get_repository),
) -> Guest:
    return repo.create_guest(event_id, payload)


@router.get("", response_model=list[Guest])
def list_guests(
    event_id: str,
    search: str | None = Query(default=None),
    attendance_status: str | None = Query(default=None),
    repo: EventRepository = Depends(get_repository),
) -> list[Guest]:
    guests = repo.list_guests(event_id)
    if search:
        q = search.strip().lower()
        guests = [
            g
            for g in guests
            if q in g.name.lower()
            or q in g.guest_id.lower()
            or q in g.group_id.lower()
            or q in g.relationship.lower()
        ]
    if attendance_status:
        att = attendance_status.strip().lower()
        guests = [g for g in guests if g.attendance_status == att]
    return guests


@router.put("/{guest_id}", response_model=Guest)
def update_guest(
    event_id: str,
    guest_id: str,
    payload: GuestUpdate,
    repo: EventRepository = Depends(get_repository),
) -> Guest:
    return repo.update_guest(event_id, guest_id, payload)


@router.delete("/{guest_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_guest(
    event_id: str,
    guest_id: str,
    service: SeatingService = Depends(get_seating_service),
) -> Response:
    service.delete_guest_safely(event_id, guest_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/import", response_model=CsvImportResult, status_code=status.HTTP_201_CREATED)
async def import_guests_csv(
    event_id: str,
    request: Request,
    repo: EventRepository = Depends(get_repository),
) -> CsvImportResult:
    repo.get_event(event_id)
    content_type = request.headers.get("content-type", "").lower()
    raw_body = (await request.body()).decode("utf-8", errors="replace")

    if "application/json" in content_type or raw_body.lstrip().startswith("{"):
        try:
            data = json.loads(raw_body)
        except json.JSONDecodeError as exc:
            raise ValidationServiceError("Malformed JSON payload for CSV import.") from exc
        csv_content = data.get("csv_content")
        if not isinstance(csv_content, str):
            raise ValidationServiceError("JSON payload must include a string 'csv_content' field.")
    else:
        csv_content = raw_body

    existing_ids = {g.guest_id for g in repo.list_guests(event_id)}
    try:
        parsed = parse_guests_csv(csv_content, existing_ids)
    except ValidationError as exc:
        raise ValidationServiceError("CSV contains invalid guest values.", details=exc.errors()) from exc

    created = repo.batch_create_guests(event_id, parsed)
    return CsvImportResult(imported_count=len(created), guests=created, errors=[])
