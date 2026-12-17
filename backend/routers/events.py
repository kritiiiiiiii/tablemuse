"""Event CRUD endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response, status

from models.events import Event, EventCreate, EventUpdate
from services import EventRepository, get_repository

router = APIRouter(prefix="/events", tags=["events"])


@router.post("", response_model=Event, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreate,
    repo: EventRepository = Depends(get_repository),
) -> Event:
    return repo.create_event(payload)


@router.get("", response_model=list[Event])
def list_events(repo: EventRepository = Depends(get_repository)) -> list[Event]:
    return repo.list_events()


@router.get("/{event_id}", response_model=Event)
def get_event(
    event_id: str,
    repo: EventRepository = Depends(get_repository),
) -> Event:
    return repo.get_event(event_id)


@router.put("/{event_id}", response_model=Event)
def update_event(
    event_id: str,
    payload: EventUpdate,
    repo: EventRepository = Depends(get_repository),
) -> Event:
    return repo.update_event(event_id, payload)


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(
    event_id: str,
    repo: EventRepository = Depends(get_repository),
) -> Response:
    repo.delete_event(event_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
