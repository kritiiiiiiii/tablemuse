"""Arrangement, assignment, validation, and generation schemas."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


class ScoringWeightsInput(BaseModel):
    """Configurable preference scoring weights."""

    elderly_comfort: float = Field(default=30.0, ge=0.0)
    vip_zone: float = Field(default=25.0, ge=0.0)
    family_proximity: float = Field(default=20.0, ge=0.0)
    preferred_zone: float = Field(default=15.0, ge=0.0)
    table_utilization: float = Field(default=10.0, ge=0.0)


class GenerateRequest(BaseModel):
    """Optional configuration when triggering seating generation."""

    weights: ScoringWeightsInput | None = None
    activate: bool = True


class ViolationDetail(BaseModel):
    """Structured description of a hard-constraint violation."""

    rule: str
    message: str
    guest_ids: list[str] = Field(default_factory=list)
    table_id: str | None = None


class ValidationReport(BaseModel):
    """Validation summary for a seating arrangement."""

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
    violations: list[ViolationDetail] = Field(default_factory=list)
    unassigned_guest_ids: list[str] = Field(default_factory=list)
    score_breakdown: dict[str, float] = Field(default_factory=dict)


class Assignment(BaseModel):
    """Stored assignment entity matching TableMuse-Assignments."""

    assignment_id: str
    event_id: str
    arrangement_id: str
    guest_id: str
    table_id: str
    assigned_at: str


class AssignmentReassignRequest(BaseModel):
    """Payload for moving a guest to another table within an arrangement."""

    table_id: str = Field(..., min_length=1, max_length=64)
    arrangement_id: str | None = None

    @field_validator("table_id")
    @classmethod
    def validate_table_id(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("table_id cannot be blank.")
        return stripped


class Arrangement(BaseModel):
    """Stored arrangement entity matching TableMuse-Arrangements."""

    arrangement_id: str
    event_id: str
    version: int
    status: Literal["valid", "invalid"]
    preference_score: int
    total_guests: int
    assigned_guests: int
    unassigned_guests: int
    constraint_violations: int
    tables_used: int
    created_at: str
    updated_at: str
    validation_summary: dict[str, Any] = Field(default_factory=dict)


class GenerateResponse(BaseModel):
    """API response returned on successful seating generation."""

    status: Literal["success"] = "success"
    arrangement_id: str
    version: int
    total_guests: int
    assigned_guests: int
    unassigned_guests: int
    constraint_violations: int
    preference_score: int
    tables_used: int
    assignments: list[Assignment] = Field(default_factory=list)
    validation: ValidationReport


class ArrangementDetailResponse(BaseModel):
    """Arrangement metadata paired with its assignments."""

    arrangement: Arrangement
    assignments: list[Assignment]
