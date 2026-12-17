"""Event and seating constraint schemas."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field, field_validator


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO 8601 format."""
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


VALID_ZONES = {"VIP", "Warm", "Sheltered", "Standard"}


def normalize_zone(value: str) -> str:
    """Normalize known seating zone names case-insensitively."""
    cleaned = value.strip()
    mapping = {z.lower(): z for z in VALID_ZONES}
    key = cleaned.lower()
    if key not in mapping:
        allowed = ", ".join(sorted(VALID_ZONES))
        raise ValueError(f"Invalid zone '{value}'. Expected one of: {allowed}")
    return mapping[key]


class ConstraintsPayload(BaseModel):
    """Structured seating constraints stored on an event."""

    together: list[list[str]] = Field(default_factory=list)
    separate: list[list[str]] = Field(default_factory=list)
    preferred_zones: dict[str, list[str]] = Field(default_factory=dict)

    @field_validator("together")
    @classmethod
    def validate_together_groups(cls, groups: list[list[str]]) -> list[list[str]]:
        cleaned_groups: list[list[str]] = []
        for group in groups:
            unique_members = list(dict.fromkeys(m.strip() for m in group if m.strip()))
            if len(unique_members) < 2:
                raise ValueError("Each 'together' group must contain at least 2 distinct guest IDs.")
            cleaned_groups.append(unique_members)
        return cleaned_groups

    @field_validator("separate")
    @classmethod
    def validate_separate_pairs(cls, pairs: list[list[str]]) -> list[list[str]]:
        cleaned_pairs: list[list[str]] = []
        for pair in pairs:
            unique_members = list(dict.fromkeys(m.strip() for m in pair if m.strip()))
            if len(unique_members) != 2:
                raise ValueError("Each 'separate' rule must contain exactly 2 distinct guest IDs.")
            cleaned_pairs.append(unique_members)
        return cleaned_pairs

    @field_validator("preferred_zones")
    @classmethod
    def validate_preferred_zones(cls, prefs: dict[str, list[str]]) -> dict[str, list[str]]:
        normalized: dict[str, list[str]] = {}
        for guest_id, zones in prefs.items():
            gid = guest_id.strip()
            if not gid:
                raise ValueError("Guest ID in preferred_zones cannot be empty.")
            norm_zones = list(dict.fromkeys(normalize_zone(z) for z in zones if z.strip()))
            if not norm_zones:
                raise ValueError(f"Guest '{gid}' in preferred_zones must specify at least one valid zone.")
            normalized[gid] = norm_zones
        return normalized


class EventCreate(BaseModel):
    """Payload for creating a new event."""

    event_id: str | None = Field(default=None, min_length=1, max_length=64)
    event_name: str = Field(..., min_length=1, max_length=200)
    venue_name: str = Field(..., min_length=1, max_length=200)
    event_date: str = Field(..., min_length=1, max_length=40)
    constraints: ConstraintsPayload = Field(default_factory=ConstraintsPayload)

    @field_validator("event_name", "venue_name", "event_date")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field cannot be blank.")
        return stripped


class EventUpdate(BaseModel):
    """Payload for updating event details."""

    event_name: str | None = Field(default=None, min_length=1, max_length=200)
    venue_name: str | None = Field(default=None, min_length=1, max_length=200)
    event_date: str | None = Field(default=None, min_length=1, max_length=40)
    constraints: ConstraintsPayload | None = None

    @field_validator("event_name", "venue_name", "event_date")
    @classmethod
    def strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field cannot be blank.")
        return stripped


class Event(BaseModel):
    """Stored event entity matching TableMuse-Events."""

    event_id: str
    event_name: str
    venue_name: str
    event_date: str
    total_guests: int = 0
    constraints: ConstraintsPayload = Field(default_factory=ConstraintsPayload)
    active_arrangement_id: str | None = None
    created_at: str
    updated_at: str


ZoneName = Literal["VIP", "Warm", "Sheltered", "Standard"]
