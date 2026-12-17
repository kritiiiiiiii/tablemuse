"""Table CRUD endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response, status

from models.tables import Table, TableCreate, TableUpdate
from services import EventRepository, SeatingService, get_repository, get_seating_service

router = APIRouter(prefix="/events/{event_id}/tables", tags=["tables"])


@router.post("", response_model=Table, status_code=status.HTTP_201_CREATED)
def create_table(
    event_id: str,
    payload: TableCreate,
    repo: EventRepository = Depends(get_repository),
) -> Table:
    return repo.create_table(event_id, payload)


@router.get("", response_model=list[Table])
def list_tables(
    event_id: str,
    repo: EventRepository = Depends(get_repository),
) -> list[Table]:
    return repo.list_tables(event_id)


@router.put("/{table_id}", response_model=Table)
def update_table(
    event_id: str,
    table_id: str,
    payload: TableUpdate,
    service: SeatingService = Depends(get_seating_service),
) -> Table:
    return service.update_table_safely(event_id, table_id, payload)


@router.delete("/{table_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_table(
    event_id: str,
    table_id: str,
    service: SeatingService = Depends(get_seating_service),
) -> Response:
    service.delete_table_safely(event_id, table_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
