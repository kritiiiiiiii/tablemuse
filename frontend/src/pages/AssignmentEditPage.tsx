import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftRight, AlertCircle } from "lucide-react";
import { COLORS } from "../theme/tokens";
import { api } from "../services/api";
import { formatApiError, useWorkspace } from "../hooks/useEventWorkspace";
import { EmptyState } from "../components/common/EmptyState";

export function AssignmentEditPage() {
  const { activeEvent, guests, tables, assignments, refreshWorkspace, pushToast } =
    useWorkspace();

  const [selectedAssignmentId, setSelectedAssignmentId] = useState("");
  const [targetTableId, setTargetTableId] = useState("");
  const [moveError, setMoveError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const guestMap = useMemo(
    () => new Map(guests.map((g) => [g.guest_id, g])),
    [guests]
  );
  const tableMap = useMemo(
    () => new Map(tables.map((t) => [t.table_id, t])),
    [tables]
  );

  if (!activeEvent || !activeEvent.active_arrangement_id) {
    return (
      <EmptyState
        icon={<ArrowLeftRight className="w-6 h-6" />}
        title="No Active Arrangement to Edit"
        description="Generate a seating arrangement first, then manually reassign guests with backend hard-constraint validation."
        action={
          <Link
            to="/seating"
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ backgroundColor: COLORS.glacierBlue }}
          >
            Go to Seating Chart
          </Link>
        }
      />
    );
  }

  const occByTable = new Map<string, number>();
  for (const a of assignments) {
    occByTable.set(a.table_id, (occByTable.get(a.table_id) ?? 0) + 1);
  }

  const currentAssignment = assignments.find(
    (a) => a.assignment_id === selectedAssignmentId
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedAssignmentId || !targetTableId) return;
    setSubmitting(true);
    setMoveError(null);
    try {
      await api.reassignGuest(
        activeEvent.event_id,
        selectedAssignmentId,
        targetTableId,
        activeEvent.active_arrangement_id ?? undefined
      );
      await refreshWorkspace(activeEvent.event_id);
      pushToast("success", "Manual reassignment validated and saved.");
      setTargetTableId("");
    } catch (err) {
      const msg = formatApiError(err);
      setMoveError(msg);
      pushToast("error", msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold">Manual Seat Reassignment</h1>
        <p className="text-sm text-slate-600">
          Moves are validated on the backend against capacity, accessibility, together, and
          separation rules before saving.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-xl border p-6 shadow-sm space-y-5"
        style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
      >
        <div>
          <label htmlFor="reassign-guest-select" className="block text-xs font-semibold mb-1.5">
            Select Guest & Current Table
          </label>
          <select
            id="reassign-guest-select"
            required
            value={selectedAssignmentId}
            onChange={(e) => {
              setSelectedAssignmentId(e.target.value);
              setMoveError(null);
            }}
            className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
            style={{ borderColor: COLORS.silver }}
          >
            <option value="">Choose assigned guest...</option>
            {assignments.map((a) => {
              const g = guestMap.get(a.guest_id);
              const t = tableMap.get(a.table_id);
              return (
                <option key={a.assignment_id} value={a.assignment_id}>
                  {g?.name ?? a.guest_id} ({a.guest_id}) — Currently at{" "}
                  {t?.table_name ?? a.table_id}
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label htmlFor="reassign-table-select" className="block text-xs font-semibold mb-1.5">
            Target Table
          </label>
          <select
            id="reassign-table-select"
            required
            value={targetTableId}
            onChange={(e) => {
              setTargetTableId(e.target.value);
              setMoveError(null);
            }}
            className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
            style={{ borderColor: COLORS.silver }}
          >
            <option value="">Choose target table...</option>
            {tables
              .filter((t) => t.table_id !== currentAssignment?.table_id)
              .map((t) => {
                const occ = occByTable.get(t.table_id) ?? 0;
                return (
                  <option key={t.table_id} value={t.table_id}>
                    {t.table_name} ({t.table_id}) · {occ}/{t.capacity} · {t.zone}
                    {t.is_accessible ? " · Accessible" : ""}
                  </option>
                );
              })}
          </select>
        </div>

        {moveError && (
          <div
            role="alert"
            className="rounded-lg border p-3 bg-rose-50 border-rose-200 text-rose-900 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{moveError}</span>
          </div>
        )}

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={submitting || !selectedAssignmentId || !targetTableId}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
            style={{ backgroundColor: COLORS.glacierBlue }}
          >
            <ArrowLeftRight className="w-4 h-4" />
            {submitting ? "Validating Move..." : "Validate & Reassign Guest"}
          </button>
          <Link
            to="/seating"
            className="px-4 py-2 rounded-lg text-sm font-medium border bg-white hover:bg-slate-50"
            style={{ borderColor: COLORS.silver }}
          >
            Back to Chart
          </Link>
        </div>
      </form>
    </div>
  );
}
