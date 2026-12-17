import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Sparkles,
  Accessibility,
  SlidersHorizontal,
  ArrowLeftRight,
  LayoutGrid,
  Map as MapIcon,
} from "lucide-react";
import { COLORS } from "../theme/tokens";
import { api } from "../services/api";
import { formatApiError, useWorkspace } from "../hooks/useEventWorkspace";
import { EmptyState } from "../components/common/EmptyState";
import { ValidityBadge, ZoneBadge } from "../components/common/StatusBadge";
import type { GuestItem, ScoringWeightsInput, TableItem } from "../types/seating";

export function SeatingChartPage() {
  const {
    activeEvent,
    tables,
    guests,
    assignments,
    validation,
    runGenerate,
    refreshWorkspace,
    pushToast,
    busyAction,
  } = useWorkspace();

  const [viewMode, setViewMode] = useState<"grid" | "floorplan">("grid");
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [showWeights, setShowWeights] = useState(false);
  const [weights, setWeights] = useState<ScoringWeightsInput>({
    elderly_comfort: 30,
    vip_zone: 25,
    family_proximity: 20,
    preferred_zone: 15,
    table_utilization: 10,
  });

  // Inline quick reassignment state
  const [movingAssignmentId, setMovingAssignmentId] = useState<string | null>(null);
  const [targetTableId, setTargetTableId] = useState<string>("");

  const guestMap = useMemo(
    () => new Map(guests.map((g) => [g.guest_id, g])),
    [guests]
  );

  const tableAssignments = useMemo(() => {
    const grouped = new Map<
      string,
      Array<{ assignmentId: string; guest: GuestItem }>
    >();
    for (const t of tables) {
      grouped.set(t.table_id, []);
    }
    for (const a of assignments) {
      const guest = guestMap.get(a.guest_id);
      if (!guest) continue;
      const list = grouped.get(a.table_id) ?? [];
      list.push({ assignmentId: a.assignment_id, guest });
      grouped.set(a.table_id, list);
    }
    return grouped;
  }, [assignments, guestMap, tables]);

  if (!activeEvent) {
    return (
      <EmptyState
        icon={<Sparkles className="w-6 h-6" />}
        title="No Event Selected"
        description="Create an event or load The Sharma Wedding demo to view the interactive seating chart."
        action={
          <Link
            to="/events"
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ backgroundColor: COLORS.glacierBlue }}
          >
            Go to Events
          </Link>
        }
      />
    );
  }

  const handleQuickMove = async (assignmentId: string) => {
    if (!targetTableId) return;
    try {
      await api.reassignGuest(
        activeEvent.event_id,
        assignmentId,
        targetTableId,
        activeEvent.active_arrangement_id ?? undefined
      );
      setMovingAssignmentId(null);
      setTargetTableId("");
      await refreshWorkspace(activeEvent.event_id);
      pushToast("success", "Guest moved and arrangement revalidated.");
    } catch (err) {
      pushToast("error", formatApiError(err));
    }
  };

  const selectedTable: TableItem | null =
    tables.find((t) => t.table_id === selectedTableId) ?? null;

  const maxX = Math.max(900, ...tables.map((t) => t.location_x + 180));
  const maxY = Math.max(620, ...tables.map((t) => t.location_y + 140));

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Visual Seating Chart</h1>
          <p className="text-sm text-slate-600">
            Active arrangement:{" "}
            <strong>{activeEvent.active_arrangement_id ?? "None generated"}</strong>
            {validation && ` · Preference Score: ${validation.preference_score}/100`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {validation && (
            <ValidityBadge
              isValid={validation.is_valid}
              violationsCount={validation.constraint_violations}
            />
          )}

          <div
            className="inline-flex rounded-lg border bg-white p-0.5"
            style={{ borderColor: COLORS.silver }}
          >
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
                viewMode === "grid" ? "text-white" : "text-slate-600"
              }`}
              style={
                viewMode === "grid"
                  ? { backgroundColor: COLORS.midnightNavy }
                  : undefined
              }
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Table Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode("floorplan")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
                viewMode === "floorplan" ? "text-white" : "text-slate-600"
              }`}
              style={
                viewMode === "floorplan"
                  ? { backgroundColor: COLORS.midnightNavy }
                  : undefined
              }
            >
              <MapIcon className="w-3.5 h-3.5" /> Floorplan
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowWeights((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border bg-white hover:bg-slate-50"
            style={{ borderColor: COLORS.silver }}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Scoring Weights
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => void runGenerate(weights)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white disabled:opacity-60"
            style={{ backgroundColor: COLORS.glacierBlue }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {activeEvent.active_arrangement_id ? "Regenerate New Version" : "Generate Seating"}
          </button>
        </div>
      </div>

      {showWeights && (
        <div
          className="rounded-xl border p-5 shadow-sm grid grid-cols-2 sm:grid-cols-5 gap-4"
          style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.iceBlue }}
        >
          {(
            [
              ["elderly_comfort", "Elderly Comfort"],
              ["vip_zone", "VIP Zone"],
              ["family_proximity", "Family Proximity"],
              ["preferred_zone", "Preferred Zone"],
              ["table_utilization", "Table Utilization"],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label className="block text-xs font-medium mb-1">{label}</label>
              <input
                type="number"
                min={0}
                max={100}
                value={weights[key]}
                onChange={(e) =>
                  setWeights((prev) => ({
                    ...prev,
                    [key]: Number(e.target.value),
                  }))
                }
                className="w-full rounded-lg border px-2.5 py-1.5 text-sm bg-white"
                style={{ borderColor: COLORS.silver }}
              />
            </div>
          ))}
        </div>
      )}

      {tables.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid className="w-6 h-6" />}
          title="No Venue Tables Yet"
          description="Add venue tables before generating a seating chart."
          action={
            <Link
              to="/tables"
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
              style={{ backgroundColor: COLORS.glacierBlue }}
            >
              Configure Tables
            </Link>
          }
        />
      ) : viewMode === "floorplan" ? (
        <div
          className="rounded-xl border p-4 shadow-sm overflow-auto"
          style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
        >
          <div
            className="relative rounded-lg border border-dashed"
            style={{
              width: `${maxX}px`,
              height: `${maxY}px`,
              backgroundColor: COLORS.frostWhite,
              borderColor: COLORS.iceBlue,
            }}
          >
            {tables.map((t) => {
              const seated = tableAssignments.get(t.table_id) ?? [];
              const available = Math.max(0, t.capacity - seated.length);
              const isSelected = selectedTableId === t.table_id;
              return (
                <button
                  key={t.table_id}
                  type="button"
                  onClick={() => setSelectedTableId(t.table_id)}
                  style={{
                    left: `${Math.max(12, t.location_x - 80)}px`,
                    top: `${Math.max(12, t.location_y - 55)}px`,
                    backgroundColor: COLORS.snowWhite,
                    borderColor: isSelected ? COLORS.midnightNavy : COLORS.glacierBlue,
                  }}
                  className={`absolute w-44 rounded-xl border-2 p-3 text-left shadow-sm transition-transform hover:scale-[1.02] ${
                    isSelected ? "ring-2 ring-offset-1" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="font-mono text-[11px] font-semibold">
                      {t.table_id}
                    </span>
                    <ZoneBadge zone={t.zone} />
                  </div>
                  <div className="text-xs font-semibold truncate">{t.table_name}</div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600">
                    <span>
                      {seated.length}/{t.capacity} seated
                    </span>
                    <span>{available} free</span>
                  </div>
                  {t.is_accessible && (
                    <div className="mt-1 inline-flex items-center gap-1 text-[10px] text-indigo-700 font-medium">
                      <Accessibility className="w-3 h-3" /> Accessible
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          {selectedTable && (
            <div className="mt-4 pt-4 border-t border-slate-200">
              <h3 className="text-sm font-semibold mb-2">
                {selectedTable.table_name} ({selectedTable.table_id}) — Seated Guests
              </h3>
              <div className="flex flex-wrap gap-2">
                {(tableAssignments.get(selectedTable.table_id) ?? []).map(({ guest }) => (
                  <span
                    key={guest.guest_id}
                    className="px-2.5 py-1 rounded-full text-xs border bg-white"
                    style={{ borderColor: COLORS.iceBlue }}
                  >
                    {guest.name} ({guest.guest_id})
                  </span>
                ))}
                {(tableAssignments.get(selectedTable.table_id) ?? []).length === 0 && (
                  <span className="text-xs text-slate-500">No guests seated here.</span>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {tables.map((t) => {
            const seated = tableAssignments.get(t.table_id) ?? [];
            const available = Math.max(0, t.capacity - seated.length);
            const fillPct = Math.min(100, Math.round((seated.length / t.capacity) * 100));

            return (
              <div
                key={t.table_id}
                className="rounded-xl border p-5 shadow-sm flex flex-col justify-between gap-4"
                style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-slate-500">
                          {t.table_id}
                        </span>
                        {t.is_accessible && (
                          <span
                            title="Wheelchair Accessible Table"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-800"
                          >
                            <Accessibility className="w-3.5 h-3.5" /> Accessible
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold">{t.table_name}</h3>
                    </div>
                    <ZoneBadge zone={t.zone} />
                  </div>

                  {/* Occupancy bar */}
                  <div className="mb-3">
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>
                        Occupied: <strong>{seated.length}/{t.capacity}</strong>
                      </span>
                      <span>Available: {available}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${fillPct}%`,
                          backgroundColor:
                            seated.length >= t.capacity
                              ? COLORS.midnightNavy
                              : COLORS.glacierBlue,
                        }}
                      />
                    </div>
                  </div>

                  {/* Seated Guests */}
                  <ul className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                    {seated.map(({ assignmentId, guest }) => (
                      <li
                        key={guest.guest_id}
                        className="rounded-lg border px-2.5 py-1.5 bg-white text-xs space-y-1.5"
                        style={{ borderColor: COLORS.frostWhite }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-medium">{guest.name}</span>{" "}
                            <span className="text-slate-400 font-mono">
                              ({guest.guest_id})
                            </span>
                            <div className="flex flex-wrap gap-1 mt-0.5">
                              {guest.group_id && (
                                <span className="text-[10px] text-slate-500">
                                  {guest.group_id}
                                </span>
                              )}
                              {guest.vip_status && (
                                <span className="px-1.5 rounded bg-amber-50 text-amber-900 text-[10px]">
                                  VIP
                                </span>
                              )}
                              {guest.is_elderly && (
                                <span className="px-1.5 rounded bg-sky-50 text-sky-900 text-[10px]">
                                  Elderly
                                </span>
                              )}
                              {guest.wheelchair_accessible && (
                                <span className="px-1.5 rounded bg-indigo-50 text-indigo-900 text-[10px]">
                                  Wheelchair
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setMovingAssignmentId(
                                movingAssignmentId === assignmentId ? null : assignmentId
                              );
                              setTargetTableId("");
                            }}
                            title="Move guest to another table"
                            className="p-1 rounded hover:bg-slate-100 text-slate-600 shrink-0"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {movingAssignmentId === assignmentId && (
                          <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100">
                            <select
                              value={targetTableId}
                              onChange={(e) => setTargetTableId(e.target.value)}
                              aria-label={`Move ${guest.name} to table`}
                              className="flex-1 rounded border px-2 py-1 text-xs bg-white"
                            >
                              <option value="">Choose target table...</option>
                              {tables
                                .filter((opt) => opt.table_id !== t.table_id)
                                .map((opt) => {
                                  const occ = (tableAssignments.get(opt.table_id) ?? []).length;
                                  return (
                                    <option key={opt.table_id} value={opt.table_id}>
                                      {opt.table_name} ({occ}/{opt.capacity} · {opt.zone})
                                    </option>
                                  );
                                })}
                            </select>
                            <button
                              type="button"
                              disabled={!targetTableId}
                              onClick={() => void handleQuickMove(assignmentId)}
                              className="px-2.5 py-1 rounded text-xs font-semibold text-white disabled:opacity-50"
                              style={{ backgroundColor: COLORS.glacierBlue }}
                            >
                              Move
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                    {seated.length === 0 && (
                      <li className="text-xs text-slate-400 py-3 text-center">
                        No guests assigned yet.
                      </li>
                    )}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
