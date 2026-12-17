"""Dependency factory and exports for TableMuse services."""

from __future__ import annotations

from functools import lru_cache

from fastapi import Depends

from config import get_settings

from .local_repository import InMemoryRepository, LocalJsonRepository
from .repository import (
    ConflictError,
    EventRepository,
    NotFoundError,
    RepositoryError,
    ValidationServiceError,
)
from .seating_service import SeatingService


@lru_cache(maxsize=1)
def get_repository() -> EventRepository:
    """Return the configured repository singleton."""
    settings = get_settings()
    if settings.storage_backend == "memory":
        return InMemoryRepository()
    return LocalJsonRepository(settings.local_data_dir)


def get_seating_service(
    repo: EventRepository = Depends(get_repository),
) -> SeatingService:
    """Return SeatingService bound to the active repository."""
    return SeatingService(repo)


__all__ = [
    "ConflictError",
    "EventRepository",
    "InMemoryRepository",
    "LocalJsonRepository",
    "NotFoundError",
    "RepositoryError",
    "SeatingService",
    "ValidationServiceError",
    "get_repository",
    "get_seating_service",
]
