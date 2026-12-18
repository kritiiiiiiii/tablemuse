import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import { AppRoutes } from "../App";
import type {
  ArrangementItem,
  AssignmentItem,
  EventItem,
  GuestItem,
  TableItem,
  ValidationReport,
} from "../types/seating";

const SAMPLE_EVENT: EventItem = {
  event_id: "EVT-1",
  event_name: "The Sharma Wedding",
  venue_name: "Royal Winter Pavilion",
  event_date: "2026-12-20",
  total_guests: 2,
  constraints: {
    together: [],
    separate: [],
    preferred_zones: {},
  },
  active_arrangement_id: "ARR001",
  created_at: "2026-12-17T00:00:00Z",
  updated_at: "2026-12-17T00:00:00Z",
};

const SAMPLE_GUESTS: GuestItem[] = [
  {
    guest_id: "G001",
    event_id: "EVT-1",
    name: "Aarav Sharma",
    group_id: "FAM-SHARMA",
    relationship: "Bride Family",
    is_elderly: false,
    wheelchair_accessible: true,
    vip_status: true,
    dietary_notes: "Vegetarian",
    attendance_status: "confirmed",
  },
  {
    guest_id: "G002",
    event_id: "EVT-1",
    name: "Meera Kapoor",
    group_id: "FAM-KAPOOR",
    relationship: "Groom Family",
    is_elderly: true,
    wheelchair_accessible: false,
    vip_status: false,
    dietary_notes: "",
    attendance_status: "confirmed",
  },
];

const SAMPLE_TABLES: TableItem[] = [
  {
    table_id: "T01",
    event_id: "EVT-1",
    table_name: "Imperial Lotus (VIP 1)",
    capacity: 10,
    zone: "VIP",
    is_accessible: true,
    location_x: 160,
    location_y: 120,
  },
  {
    table_id: "T02",
    event_id: "EVT-1",
    table_name: "Hearthside Rose (Warm 1)",
    capacity: 10,
    zone: "Warm",
    is_accessible: false,
    location_x: 380,
    location_y: 120,
  },
];

const SAMPLE_ARRANGEMENTS: ArrangementItem[] = [
  {
    arrangement_id: "ARR002",
    event_id: "EVT-1",
    version: 2,
    status: "valid",
    preference_score: 94,
    total_guests: 2,
    assigned_guests: 2,
    unassigned_guests: 0,
    constraint_violations: 0,
    tables_used: 2,
    created_at: "2026-12-17T01:00:00Z",
    updated_at: "2026-12-17T01:00:00Z",
    validation_summary: {},
  },
  {
    arrangement_id: "ARR001",
    event_id: "EVT-1",
    version: 1,
    status: "valid",
    preference_score: 88,
    total_guests: 2,
    assigned_guests: 2,
    unassigned_guests: 0,
    constraint_violations: 0,
    tables_used: 2,
    created_at: "2026-12-17T00:30:00Z",
    updated_at: "2026-12-17T00:30:00Z",
    validation_summary: {},
  },
];

const SAMPLE_ASSIGNMENTS: AssignmentItem[] = [
  {
    assignment_id: "ARR001#G001",
    event_id: "EVT-1",
    arrangement_id: "ARR001",
    guest_id: "G001",
    table_id: "T01",
    assigned_at: "2026-12-17T00:30:00Z",
  },
  {
    assignment_id: "ARR001#G002",
    event_id: "EVT-1",
    arrangement_id: "ARR001",
    guest_id: "G002",
    table_id: "T02",
    assigned_at: "2026-12-17T00:30:00Z",
  },
];

const SAMPLE_VALIDATION: ValidationReport = {
  is_valid: true,
  total_guests: 2,
  confirmed_guests: 2,
  assigned_guests: 2,
  unassigned_guests: 0,
  total_tables: 2,
  total_capacity: 20,
  occupied_seats: 2,
  available_seats: 18,
  constraint_violations: 0,
  preference_score: 88,
  violations: [],
  unassigned_guest_ids: [],
  score_breakdown: {
    elderly_comfort: 100,
    vip_zone: 100,
    family_proximity: 100,
    preferred_zone: 100,
    table_utilization: 20,
  },
};

function mockWorkspaceFetch(customHandler?: (url: string, init?: RequestInit) => Response | null) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input);
    if (customHandler) {
      const override = customHandler(url, init);
      if (override) return override;
    }

    const json = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json" },
      });

    if (url.endsWith("/events")) return json([SAMPLE_EVENT]);
    if (url.endsWith("/events/EVT-1")) return json(SAMPLE_EVENT);
    if (url.includes("/events/EVT-1/guests") && (!init?.method || init.method === "GET")) {
      return json(SAMPLE_GUESTS);
    }
    if (url.endsWith("/events/EVT-1/tables") && (!init?.method || init.method === "GET")) {
      return json(SAMPLE_TABLES);
    }
    if (url.endsWith("/events/EVT-1/arrangements")) return json(SAMPLE_ARRANGEMENTS);
    if (url.includes("/events/EVT-1/assignments")) return json(SAMPLE_ASSIGNMENTS);
    if (url.includes("/events/EVT-1/validate")) return json(SAMPLE_VALIDATION);

    return json({});
  });
}

describe("TableMuse core screens", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("renders dashboard metrics for the active event", async () => {
    mockWorkspaceFetch();
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Score:\s*88\/100/)).toBeInTheDocument();
    });
    expect(screen.getByText("Table Occupancy vs Capacity")).toBeInTheDocument();
    expect(screen.getByText("Valid Arrangement")).toBeInTheDocument();
  });

  it("submits a new guest on the Guests page", async () => {
    const fetchMock = mockWorkspaceFetch((url, init) => {
      if (url.endsWith("/events/EVT-1/guests") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            ...SAMPLE_GUESTS[0],
            guest_id: "G003",
            name: "Kabir Malhotra",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      return null;
    });

    render(
      <MemoryRouter initialEntries={["/guests"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Aarav Sharma")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Add Guest/i }));
    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: "Kabir Malhotra" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Guest/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/events/EVT-1/guests",
        expect.objectContaining({ method: "POST" })
      );
    });
  });

  it("previews CSV rows and displays backend validation errors on import failure", async () => {
    mockWorkspaceFetch((url, init) => {
      if (url.endsWith("/events/EVT-1/guests/import") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            detail: "CSV import failed validation with 1 error(s).",
            details: [
              {
                row_number: 2,
                guest_id: "G001",
                field: "guest_id",
                message: "Guest ID 'G001' already exists in this event.",
              },
            ],
          }),
          { status: 422, headers: { "Content-Type": "application/json" } }
        );
      }
      return null;
    });

    render(
      <MemoryRouter initialEntries={["/guests/import"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("CSV Guest Import")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Load 2-Row Sample/i }));
    expect(screen.getByText(/Client Preview/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Validate & Import Guests/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Guest ID 'G001' already exists in this event."
      );
    });
  });

  it("configures a new table on the Tables page", async () => {
    const fetchMock = mockWorkspaceFetch((url, init) => {
      if (url.endsWith("/events/EVT-1/tables") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            table_id: "T03",
            event_id: "EVT-1",
            table_name: "Frost Alcove",
            capacity: 8,
            zone: "Sheltered",
            is_accessible: true,
            location_x: 560,
            location_y: 120,
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      return null;
    });

    render(
      <MemoryRouter initialEntries={["/tables"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Imperial Lotus (VIP 1)")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Table Name/i), {
      target: { value: "Frost Alcove" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add Table/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/events/EVT-1/tables",
        expect.objectContaining({ method: "POST" })
      );
    });
  });

  it("renders visual seating chart and activates arrangement versions", async () => {
    const fetchMock = mockWorkspaceFetch((url, init) => {
      if (url.endsWith("/arrangements/ARR002/activate") && init?.method === "PUT") {
        return new Response(JSON.stringify(SAMPLE_ARRANGEMENTS[0]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return null;
    });

    render(
      <MemoryRouter initialEntries={["/seating"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Visual Seating Chart")).toBeInTheDocument();
      expect(screen.getByText("Imperial Lotus (VIP 1)")).toBeInTheDocument();
      expect(screen.getByText("Aarav Sharma")).toBeInTheDocument();
    });

    // Navigate to Arrangements page via sidebar link
    fireEvent.click(screen.getByRole("link", { name: /Arrangements/i }));
    await waitFor(() => {
      expect(screen.getByText(/ARR002 \(Version 2\)/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Set as Active/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/events/EVT-1/arrangements/ARR002/activate",
        expect.objectContaining({ method: "PUT" })
      );
    });
  });

  it("shows validation summary for the selected export arrangement and revalidates it", async () => {
    let arr2RunCount = 0;
    const fetchMock = mockWorkspaceFetch((url) => {
      if (url.includes("/events/EVT-1/validate?arrangement_id=ARR002")) {
        arr2RunCount += 1;
        const report: ValidationReport =
          arr2RunCount === 1
            ? {
                ...SAMPLE_VALIDATION,
                is_valid: false,
                constraint_violations: 1,
                preference_score: 94,
                violations: [
                  {
                    rule: "accessibility",
                    message: "Guest G001 requires an accessible table.",
                    guest_ids: ["G001"],
                    table_id: "T02",
                  },
                ],
              }
            : {
                ...SAMPLE_VALIDATION,
                is_valid: true,
                constraint_violations: 0,
                preference_score: 95,
                violations: [],
              };
        return new Response(JSON.stringify(report), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return null;
    });

    render(
      <MemoryRouter initialEntries={["/export"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Validation Summary — ARR001")).toBeInTheDocument();
      expect(screen.getByText("88/100")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Arrangement Version to Export/i), {
      target: { value: "ARR002" },
    });

    await waitFor(() => {
      expect(screen.getByText("Validation Summary — ARR002")).toBeInTheDocument();
      expect(screen.getByText("94/100")).toBeInTheDocument();
      expect(
        screen.getByText(/Guest G001 requires an accessible table\./i)
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Run Validation/i }));

    await waitFor(() => {
      expect(screen.getByText("95/100")).toBeInTheDocument();
      expect(screen.getByText("Valid Arrangement")).toBeInTheDocument();
    });

    expect(
      fetchMock.mock.calls.filter(([u, init]) =>
        String(u).includes("/events/EVT-1/validate?arrangement_id=ARR002") &&
        init?.method === "POST"
      ).length
    ).toBe(2);
  });

  it("surfaces backend error banner when API calls fail", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ detail: "Backend unavailable" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Backend unavailable");
    });
  });
});
