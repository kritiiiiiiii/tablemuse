"""Venue table schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

from .events import normalize_zone

TableZone = Literal["VIP", "Warm", "Sheltered", "Standard"]


class TableCreate(BaseModel):
    """Payload for creating a venue table."""

    table_id: str | None = Field(default=None, min_length=1, max_length=64)
    table_name: str = Field(..., min_length=1, max_length=120)
    capacity: int = Field(..., ge=1, le=100)
    zone: TableZone = "Standard"
    is_accessible: bool = False
    location_x: float = 0.0
    location_y: float = 0.0

    @field_validator("table_name")
    @classmethod
    def validate_table_name(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Table name cannot be blank.")
        return stripped

    @field_validator("zone", mode="before")
    @classmethod
    def validate_zone(cls, value: str) -> str:
        return normalize_zone(str(value))


class TableUpdate(BaseModel):
    """Payload for updating a venue table."""

    table_name: str | None = Field(default=None, min_length=1, max_length=120)
    capacity: int | None = Field(default=None, ge=1, le=100)
    zone: TableZone | None = None
    is_accessible: bool | None = None
    location_x: float | None = None
    location_y: float | None = None

    @field_validator("table_name")
    @classmethod
    def validate_optional_table_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        if not stripped:
            raise ValueError("Table name cannot be blank.")
        return stripped

    @field_validator("zone", mode="before")
    @classmethod
    def validate_optional_zone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return normalize_zone(str(value))


class Table(BaseModel):
    """Stored table entity matching TableMuse-Tables."""

    table_id: str
    event_id: str
    table_name: str
    capacity: int
    zone: TableZone = "Standard"
    is_accessible: bool = False
    location_x: float = 0.0
    location_y: float = 0.0
