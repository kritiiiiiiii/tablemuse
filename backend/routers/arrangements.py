"""Arrangement versioning endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from models.arrangements import Arrangement, ArrangementDetailResponse, Assignment
from services import EventRepository, SeatingService, get_repository, get_seating_service

router = APIRouter(prefix="/events/{event_id}/arrangements", tags=["arrangements"])


@router.get("", response_model=list[Arrangement])
def list_arrangements(
    event_id: str,
    repo: EventRepository = Depends(get_repository),
) -> list[Arrangement]:
    return repo.list_arrangements(event_id)


@router.get("/active", response_model=ArrangementDetailResponse)
def get_active_arrangement(
    event_id: str,
    service: SeatingService = Depends(get_seating_service),
) -> ArrangementDetailResponse:
    active_id = service.resolve_arrangement_id(event_id, None)
    return service.get_arrangement_detail(event_id, active_id)


@router.get("/{arrangement_id}", response_model=Arrangement)
def get_arrangement(
    event_id: str,
    arrangement_id: str,
    repo: EventRepository = Depends(get_repository),
) -> Arrangement:
    return repo.get_arrangement(event_id, arrangement_id)


@router.put("/{arrangement_id}/activate", response_model=Arrangement)
def activate_arrangement(
    event_id: str,
    arrangement_id: str,
    service: SeatingService = Depends(get_seating_service),
) -> Arrangement:
    return service.activate_arrangement(event_id, arrangement_id)


@router.get("/{arrangement_id}/assignments", response_model=list[Assignment])
def get_arrangement_assignments(
    event_id: str,
    arrangement_id: str,
    service: SeatingService = Depends(get_seating_service),
) -> list[Assignment]:
    return service.get_assignments(event_id, arrangement_id)
