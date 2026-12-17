import sharmaData from "./sharma_wedding.json";
import { api } from "../services/api";
import type { ConstraintsPayload, EventItem, TableZone } from "../types/seating";

function toGuestsCsv(guests: typeof sharmaData.guests): string {
  const headers = [
    "guest_id",
    "name",
    "group_id",
    "relationship",
    "is_elderly",
    "wheelchair_accessible",
    "vip_status",
    "dietary_notes",
    "attendance_status",
  ];
  const rows = guests.map((g) =>
    [
      g.guest_id,
      g.name,
      g.group_id,
      g.relationship,
      String(g.is_elderly),
      String(g.wheelchair_accessible),
      String(g.vip_status),
      g.dietary_notes,
      g.attendance_status,
    ]
      .map((val) => `"${String(val).replace(/"/g, '""')}"`)
      .join(",")
  );
  return [headers.join(","), ...rows].join("\n");
}

export const SHARMA_WEDDING_CSV_TEMPLATE = toGuestsCsv(sharmaData.guests);

export async function seedSharmaWeddingDemo(generateInitial = true): Promise<EventItem> {
  const created = await api.createEvent({
    event_name: sharmaData.event_name,
    venue_name: sharmaData.venue_name,
    event_date: sharmaData.event_date,
  });

  await Promise.all(
    sharmaData.tables.map((t) =>
      api.createTable(created.event_id, {
        table_id: t.table_id,
        table_name: t.table_name,
        capacity: t.capacity,
        zone: t.zone as TableZone,
        is_accessible: t.is_accessible,
        location_x: t.location_x,
        location_y: t.location_y,
      })
    )
  );

  await api.importGuestsCsv(created.event_id, SHARMA_WEDDING_CSV_TEMPLATE);

  const constraints: ConstraintsPayload = {
    together: sharmaData.constraints.together,
    separate: sharmaData.constraints.separate,
    preferred_zones: sharmaData.constraints.preferred_zones as Record<string, TableZone[]>,
  };
  await api.saveConstraints(created.event_id, constraints);

  if (generateInitial) {
    await api.generateSeating(created.event_id);
  }

  return api.getEvent(created.event_id);
}
