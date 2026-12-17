import { Link } from "react-router-dom";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  Users,
  UserCheck,
  Grid2X2,
  Armchair,
  Sparkles,
  ArrowRight,
  CalendarHeart,
} from "lucide-react";
import { COLORS } from "../theme/tokens";
import { useWorkspace } from "../hooks/useEventWorkspace";
import { EmptyState } from "../components/common/EmptyState";
import { ValidityBadge } from "../components/common/StatusBadge";

export function DashboardPage() {
  const { activeEvent, guests, tables, assignments, validation, arrangements } =
    useWorkspace();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={<CalendarHeart className="w-6 h-6" />}
        title="No Active Event Selected"
        description="Create a wedding event or load The Sharma Wedding demonstration dataset to start managing guests and tables."
        action={
          <Link
            to="/events"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ backgroundColor: COLORS.glacierBlue }}
          >
            Go to Events
            <ArrowRight className="w-4 h-4" />
          </Link>
        }
      />
    );
  }

  const confirmedGuests = guests.filter((g) => g.attendance_status === "confirmed");
  const totalCapacity = tables.reduce((acc, t) => acc + t.capacity, 0);
  const assignedCount = assignments.length;
  const availableSeats = Math.max(0, totalCapacity - assignedCount);

  const occupancyByTable = new Map<string, number>();
  for (const a of assignments) {
    occupancyByTable.set(a.table_id, (occupancyByTable.get(a.table_id) ?? 0) + 1);
  }

  const chartData = tables.map((t) => ({
    name: t.table_id,
    occupied: occupancyByTable.get(t.table_id) ?? 0,
    capacity: t.capacity,
  }));

  const metrics = [
    { label: "Total Guests", value: guests.length, icon: Users },
    { label: "Confirmed Guests", value: confirmedGuests.length, icon: UserCheck },
    { label: "Total Tables", value: tables.length, icon: Grid2X2 },
    { label: "Assigned Guests", value: assignedCount, icon: Sparkles },
    { label: "Available Seats", value: availableSeats, icon: Armchair },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{activeEvent.event_name}</h1>
          <p className="text-sm text-slate-600">
            {activeEvent.venue_name} · {activeEvent.event_date}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {validation ? (
            <ValidityBadge
              isValid={validation.is_valid}
              violationsCount={validation.constraint_violations}
            />
          ) : (
            <span className="text-xs font-medium px-3 py-1 rounded-full border bg-white text-slate-600">
              No arrangement generated yet
            </span>
          )}
          {validation && (
            <span
              className="text-xs font-semibold px-3 py-1 rounded-full border"
              style={{
                backgroundColor: COLORS.snowWhite,
                borderColor: COLORS.champagne,
              }}
            >
              Score: {validation.preference_score}/100
            </span>
          )}
        </div>
      </div>

      {/* 6 Required Dashboard Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {metrics.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="rounded-xl border p-4 shadow-sm"
            style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-500">{label}</span>
              <Icon className="w-4 h-4" style={{ color: COLORS.glacierBlue }} />
            </div>
            <div className="text-2xl font-bold">{value}</div>
          </div>
        ))}
        <div
          className="rounded-xl border p-4 shadow-sm"
          style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
        >
          <div className="text-xs font-medium text-slate-500 mb-2">
            Arrangement Validity
          </div>
          <div className="text-base font-bold">
            {validation
              ? validation.is_valid
                ? "Valid"
                : `${validation.constraint_violations} Violation(s)`
              : "Pending"}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {arrangements.length} saved version(s)
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Table Occupancy Chart */}
        <div
          className="lg:col-span-2 rounded-xl border p-5 shadow-sm"
          style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold">Table Occupancy vs Capacity</h2>
            <Link
              to="/seating"
              className="text-xs font-semibold hover:underline"
              style={{ color: COLORS.glacierBlue }}
            >
              Open Visual Chart →
            </Link>
          </div>
          {chartData.length === 0 ? (
            <p className="text-sm text-slate-500 py-12 text-center">
              Add tables in Tables & Zones to view capacity distribution.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DCE5EE" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="occupied" name="Occupied" fill={COLORS.midnightNavy} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="capacity" name="Capacity" fill={COLORS.iceBlue} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Preference Score Breakdown */}
        <div
          className="rounded-xl border p-5 shadow-sm flex flex-col justify-between"
          style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
        >
          <div>
            <h2 className="text-base font-semibold mb-4">Preference Score Breakdown</h2>
            {!validation ? (
              <p className="text-sm text-slate-500">
                Click <strong>Generate Seating</strong> in the header once tables and confirmed
                guests are added.
              </p>
            ) : (
              <div className="space-y-3">
                {[
                  { key: "elderly_comfort", label: "Elderly Comfort (30%)" },
                  { key: "vip_zone", label: "VIP Zone Match (25%)" },
                  { key: "family_proximity", label: "Family Proximity (20%)" },
                  { key: "preferred_zone", label: "Preferred Zones (15%)" },
                  { key: "table_utilization", label: "Table Utilization (10%)" },
                ].map(({ key, label }) => {
                  const pct = Math.round(validation.score_breakdown[key] ?? 0);
                  return (
                    <div key={key}>
                      <div className="flex justify-between text-xs font-medium mb-1">
                        <span>{label}</span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: COLORS.glacierBlue,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-5 mt-5 border-t border-slate-200 flex flex-wrap gap-2">
            <Link
              to="/guests/import"
              className="text-xs font-medium px-3 py-1.5 rounded-lg border bg-white hover:bg-slate-50"
              style={{ borderColor: COLORS.silver }}
            >
              Import CSV
            </Link>
            <Link
              to="/constraints"
              className="text-xs font-medium px-3 py-1.5 rounded-lg border bg-white hover:bg-slate-50"
              style={{ borderColor: COLORS.silver }}
            >
              Edit Constraints
            </Link>
            <Link
              to="/export"
              className="text-xs font-medium px-3 py-1.5 rounded-lg border bg-white hover:bg-slate-50"
              style={{ borderColor: COLORS.silver }}
            >
              Export Plan
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
