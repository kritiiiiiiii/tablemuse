"""CSV guest import validation and seating export helpers."""

from __future__ import annotations

import csv
import io

from models.arrangements import Arrangement, Assignment
from models.events import Event
from models.guests import CsvImportError, Guest, GuestCreate
from models.tables import Table

from .repository import ValidationServiceError

REQUIRED_CSV_COLUMNS = {"name"}
ALLOWED_ATTENDANCE = {"confirmed", "pending", "declined"}


def _parse_bool(raw: str | None, field: str, row_num: int, guest_id: str | None) -> tuple[bool | None, CsvImportError | None]:
    if raw is None or raw.strip() == "":
        return False, None
    val = raw.strip().lower()
    if val in {"true", "1", "yes", "y"}:
        return True, None
    if val in {"false", "0", "no", "n"}:
        return False, None
    return None, CsvImportError(
        row_number=row_num,
        guest_id=guest_id,
        field=field,
        message=f"Invalid boolean '{raw}' for '{field}'. Expected true/false or yes/no.",
    )


def parse_guests_csv(
    csv_content: str,
    existing_guest_ids: set[str],
) -> list[GuestCreate]:
    """Parse and strictly validate guest CSV rows; raises ValidationServiceError on issues."""
    cleaned_csv = csv_content.lstrip("\ufeff").strip()
    if not cleaned_csv:
        raise ValidationServiceError("CSV content is empty.")

    reader = csv.DictReader(io.StringIO(cleaned_csv))
    if not reader.fieldnames:
        raise ValidationServiceError("CSV header row is missing.")

    normalized_headers = [h.strip() for h in reader.fieldnames if h is not None]
    missing_cols = sorted(REQUIRED_CSV_COLUMNS - set(normalized_headers))
    if missing_cols:
        raise ValidationServiceError(
            f"Missing required CSV column(s): {', '.join(missing_cols)}.",
            details=[
                CsvImportError(
                    row_number=1,
                    field=col,
                    message=f"Required column '{col}' is missing.",
                ).model_dump()
                for col in missing_cols
            ],
        )

    errors: list[CsvImportError] = []
    parsed_guests: list[GuestCreate] = []
    seen_csv_ids: set[str] = set()

    for row_num, raw_row in enumerate(reader, start=2):
        row = {
            (k.strip() if k is not None else ""): (v.strip() if v is not None else "")
            for k, v in raw_row.items()
        }
        if not any(row.values()):
            continue

        gid = row.get("guest_id") or None
        if gid:
            if gid in seen_csv_ids:
                errors.append(
                    CsvImportError(
                        row_number=row_num,
                        guest_id=gid,
                        field="guest_id",
                        message=f"Duplicate guest_id '{gid}' within CSV.",
                    )
                )
            elif gid in existing_guest_ids:
                errors.append(
                    CsvImportError(
                        row_number=row_num,
                        guest_id=gid,
                        field="guest_id",
                        message=f"Guest ID '{gid}' already exists in this event.",
                    )
                )
            seen_csv_ids.add(gid)

        name = row.get("name", "")
        if not name:
            errors.append(
                CsvImportError(
                    row_number=row_num,
                    guest_id=gid,
                    field="name",
                    message="Guest 'name' is required and cannot be blank.",
                )
            )

        is_elderly, err_elderly = _parse_bool(row.get("is_elderly"), "is_elderly", row_num, gid)
        if err_elderly:
            errors.append(err_elderly)

        wheelchair, err_wc = _parse_bool(
            row.get("wheelchair_accessible"), "wheelchair_accessible", row_num, gid
        )
        if err_wc:
            errors.append(err_wc)

        vip, err_vip = _parse_bool(row.get("vip_status"), "vip_status", row_num, gid)
        if err_vip:
            errors.append(err_vip)

        att_raw = (row.get("attendance_status") or "confirmed").lower()
        if att_raw not in ALLOWED_ATTENDANCE:
            errors.append(
                CsvImportError(
                    row_number=row_num,
                    guest_id=gid,
                    field="attendance_status",
                    message=f"Invalid attendance_status '{att_raw}'. Expected confirmed, pending, or declined.",
                )
            )

        if (
            name
            and err_elderly is None
            and err_wc is None
            and err_vip is None
            and att_raw in ALLOWED_ATTENDANCE
        ):
            parsed_guests.append(
                GuestCreate(
                    guest_id=gid,
                    name=name,
                    group_id=row.get("group_id", ""),
                    relationship=row.get("relationship", ""),
                    is_elderly=bool(is_elderly),
                    wheelchair_accessible=bool(wheelchair),
                    vip_status=bool(vip),
                    dietary_notes=row.get("dietary_notes", ""),
                    attendance_status=att_raw,  # type: ignore[arg-type]
                )
            )

    if not parsed_guests and not errors:
        raise ValidationServiceError("CSV file contains no guest rows.")

    if errors:
        raise ValidationServiceError(
            f"CSV import failed validation with {len(errors)} error(s).",
            details=[e.model_dump() for e in errors],
        )

    return parsed_guests


def export_arrangement_to_csv(
    event: Event,
    arrangement: Arrangement,
    assignments: list[Assignment],
    guests: list[Guest],
    tables: list[Table],
) -> str:
    """Serialize seating assignments into a downloadable CSV string."""
    guest_map = {g.guest_id: g for g in guests}
    table_map = {t.table_id: t for t in tables}

    output = io.StringIO()
    fieldnames = [
        "event_id",
        "event_name",
        "arrangement_id",
        "version",
        "assignment_id",
        "guest_id",
        "guest_name",
        "group_id",
        "relationship",
        "table_id",
        "table_name",
        "zone",
        "is_accessible",
        "is_elderly",
        "wheelchair_accessible",
        "vip_status",
        "dietary_notes",
        "attendance_status",
        "assigned_at",
    ]
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()

    for item in sorted(assignments, key=lambda a: (a.table_id, a.guest_id)):
        guest = guest_map.get(item.guest_id)
        table = table_map.get(item.table_id)
        writer.writerow(
            {
                "event_id": event.event_id,
                "event_name": event.event_name,
                "arrangement_id": arrangement.arrangement_id,
                "version": arrangement.version,
                "assignment_id": item.assignment_id,
                "guest_id": item.guest_id,
                "guest_name": guest.name if guest else "",
                "group_id": guest.group_id if guest else "",
                "relationship": guest.relationship if guest else "",
                "table_id": item.table_id,
                "table_name": table.table_name if table else "",
                "zone": table.zone if table else "",
                "is_accessible": table.is_accessible if table else "",
                "is_elderly": guest.is_elderly if guest else "",
                "wheelchair_accessible": guest.wheelchair_accessible if guest else "",
                "vip_status": guest.vip_status if guest else "",
                "dietary_notes": guest.dietary_notes if guest else "",
                "attendance_status": guest.attendance_status if guest else "",
                "assigned_at": item.assigned_at,
            }
        )

    return output.getvalue()
