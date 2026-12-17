"""Guest and CSV import schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

AttendanceStatus = Literal["confirmed", "pending", "declined"]


class GuestCreate(BaseModel):
    """Payload for creating a guest."""

    guest_id: str | None = Field(default=None, min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=150)
    group_id: str = Field(default="", max_length=80)
    relationship: str = Field(default="", max_length=80)
    is_elderly: bool = False
    wheelchair_accessible: bool = False
    vip_status: bool = False
    dietary_notes: str = Field(default="", max_length=300)
    attendance_status: AttendanceStatus = "confirmed"

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Guest name cannot be blank.")
        return stripped

    @field_validator("group_id", "relationship", "dietary_notes")
    @classmethod
    def strip_strings(cls, value: str) -> str:
        return value.strip()

    @field_validator("attendance_status", mode="before")
    @classmethod
    def normalize_attendance(cls, value: str) -> str:
        if isinstance(value, str):
            return value.strip().lower()
        return value


class GuestUpdate(BaseModel):
    """Payload for updating a guest."""

    name: str | None = Field(default=None, min_length=1, max_length=150)
    group_id: str | None = Field(default=None, max_length=80)
    relationship: str | None = Field(default=None, max_length=80)
    is_elderly: bool | None = None
    wheelchair_accessible: bool | None = None
    vip_status: bool | None = None
    dietary_notes: str | None = Field(default=None, max_length=300)
    attendance_status: AttendanceStatus | None = None

    @field_validator("name")
    @classmethod
    def validate_optional_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        if not stripped:
            raise ValueError("Guest name cannot be blank.")
        return stripped

    @field_validator("attendance_status", mode="before")
    @classmethod
    def normalize_attendance(cls, value: str | None) -> str | None:
        if isinstance(value, str):
            return value.strip().lower()
        return value


class Guest(BaseModel):
    """Stored guest entity matching TableMuse-Guests."""

    guest_id: str
    event_id: str
    name: str
    group_id: str = ""
    relationship: str = ""
    is_elderly: bool = False
    wheelchair_accessible: bool = False
    vip_status: bool = False
    dietary_notes: str = ""
    attendance_status: AttendanceStatus = "confirmed"


class CsvImportRequest(BaseModel):
    """JSON payload carrying raw CSV text for guest import."""

    csv_content: str = Field(..., min_length=1)


class CsvImportError(BaseModel):
    """Row-level error reported during CSV validation."""

    row_number: int
    guest_id: str | None = None
    field: str | None = None
    message: str


class CsvImportResult(BaseModel):
    """Summary returned after CSV guest import."""

    imported_count: int
    guests: list[Guest]
    errors: list[CsvImportError] = Field(default_factory=list)
