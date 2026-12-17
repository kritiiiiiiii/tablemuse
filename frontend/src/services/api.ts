import type {
  ArrangementDetailResponse,
  ArrangementItem,
  AssignmentItem,
  ConstraintsPayload,
  CsvImportResult,
  EventCreatePayload,
  EventItem,
  EventUpdatePayload,
  GenerateResponse,
  GuestCreatePayload,
  GuestItem,
  GuestUpdatePayload,
  ScoringWeightsInput,
  TableCreatePayload,
  TableItem,
  TableUpdatePayload,
  ValidationReport,
} from "../types/seating";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export class ApiClientError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.details = details;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "detail" in payload
        ? String((payload as { detail: unknown }).detail)
        : `Request failed with HTTP ${response.status}`;
    const details =
      typeof payload === "object" && payload !== null && "details" in payload
        ? (payload as { details: unknown }).details
        : undefined;
    throw new ApiClientError(message, response.status, details);
  }

  return payload as T;
}

export const api = {
  health: () => request<{ status: string; service?: string }>("/health"),

  // Events
  listEvents: () => request<EventItem[]>("/events"),
  createEvent: (body: EventCreatePayload) =>
    request<EventItem>("/events", { method: "POST", body: JSON.stringify(body) }),
  getEvent: (eventId: string) =>
    request<EventItem>(`/events/${encodeURIComponent(eventId)}`),
  updateEvent: (eventId: string, body: EventUpdatePayload) =>
    request<EventItem>(`/events/${encodeURIComponent(eventId)}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  deleteEvent: (eventId: string) =>
    request<void>(`/events/${encodeURIComponent(eventId)}`, { method: "DELETE" }),

  // Guests
  listGuests: (eventId: string, search?: string) => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    return request<GuestItem[]>(`/events/${encodeURIComponent(eventId)}/guests${qs}`);
  },
  createGuest: (eventId: string, body: GuestCreatePayload) =>
    request<GuestItem>(`/events/${encodeURIComponent(eventId)}/guests`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateGuest: (eventId: string, guestId: string, body: GuestUpdatePayload) =>
    request<GuestItem>(
      `/events/${encodeURIComponent(eventId)}/guests/${encodeURIComponent(guestId)}`,
      { method: "PUT", body: JSON.stringify(body) }
    ),
  deleteGuest: (eventId: string, guestId: string) =>
    request<void>(
      `/events/${encodeURIComponent(eventId)}/guests/${encodeURIComponent(guestId)}`,
      { method: "DELETE" }
    ),
  importGuestsCsv: (eventId: string, csvContent: string) =>
    request<CsvImportResult>(
      `/events/${encodeURIComponent(eventId)}/guests/import`,
      { method: "POST", body: JSON.stringify({ csv_content: csvContent }) }
    ),

  // Tables
  listTables: (eventId: string) =>
    request<TableItem[]>(`/events/${encodeURIComponent(eventId)}/tables`),
  createTable: (eventId: string, body: TableCreatePayload) =>
    request<TableItem>(`/events/${encodeURIComponent(eventId)}/tables`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateTable: (eventId: string, tableId: string, body: TableUpdatePayload) =>
    request<TableItem>(
      `/events/${encodeURIComponent(eventId)}/tables/${encodeURIComponent(tableId)}`,
      { method: "PUT", body: JSON.stringify(body) }
    ),
  deleteTable: (eventId: string, tableId: string) =>
    request<void>(
      `/events/${encodeURIComponent(eventId)}/tables/${encodeURIComponent(tableId)}`,
      { method: "DELETE" }
    ),

  // Constraints, Seating & Validation
  saveConstraints: (eventId: string, body: ConstraintsPayload) =>
    request<EventItem>(`/events/${encodeURIComponent(eventId)}/constraints`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  generateSeating: (eventId: string, weights?: ScoringWeightsInput) =>
    request<GenerateResponse>(`/events/${encodeURIComponent(eventId)}/generate`, {
      method: "POST",
      body: JSON.stringify(weights ? { weights, activate: true } : { activate: true }),
    }),
  getAssignments: (eventId: string, arrangementId?: string) => {
    const qs = arrangementId
      ? `?arrangement_id=${encodeURIComponent(arrangementId)}`
      : "";
    return request<AssignmentItem[]>(
      `/events/${encodeURIComponent(eventId)}/assignments${qs}`
    );
  },
  validateArrangement: (eventId: string, arrangementId?: string) => {
    const qs = arrangementId
      ? `?arrangement_id=${encodeURIComponent(arrangementId)}`
      : "";
    return request<ValidationReport>(
      `/events/${encodeURIComponent(eventId)}/validate${qs}`,
      { method: "POST" }
    );
  },
  reassignGuest: (
    eventId: string,
    assignmentId: string,
    tableId: string,
    arrangementId?: string
  ) =>
    request<AssignmentItem>(
      `/events/${encodeURIComponent(eventId)}/assignments/${encodeURIComponent(assignmentId)}`,
      {
        method: "PUT",
        body: JSON.stringify({ table_id: tableId, arrangement_id: arrangementId }),
      }
    ),

  // Arrangements
  listArrangements: (eventId: string) =>
    request<ArrangementItem[]>(
      `/events/${encodeURIComponent(eventId)}/arrangements`
    ),
  getActiveArrangement: (eventId: string) =>
    request<ArrangementDetailResponse>(
      `/events/${encodeURIComponent(eventId)}/arrangements/active`
    ),
  activateArrangement: (eventId: string, arrangementId: string) =>
    request<ArrangementItem>(
      `/events/${encodeURIComponent(eventId)}/arrangements/${encodeURIComponent(arrangementId)}/activate`,
      { method: "PUT" }
    ),
  getArrangementAssignments: (eventId: string, arrangementId: string) =>
    request<AssignmentItem[]>(
      `/events/${encodeURIComponent(eventId)}/arrangements/${encodeURIComponent(arrangementId)}/assignments`
    ),

  // Export
  exportCsvText: async (eventId: string, arrangementId?: string): Promise<string> => {
    const qs = arrangementId
      ? `?arrangement_id=${encodeURIComponent(arrangementId)}`
      : "";
    const response = await fetch(
      `${API_BASE}/events/${encodeURIComponent(eventId)}/export${qs}`
    );
    if (!response.ok) {
      throw new ApiClientError(`Export failed (HTTP ${response.status})`, response.status);
    }
    return response.text();
  },
};
