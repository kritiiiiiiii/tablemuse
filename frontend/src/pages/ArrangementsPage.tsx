import { Link } from "react-router-dom";
import { History, CheckCircle2 } from "lucide-react";
import { COLORS } from "../theme/tokens";
import { api } from "../services/api";
import { formatApiError, useWorkspace } from "../hooks/useEventWorkspace";
import { EmptyState } from "../components/common/EmptyState";
import { ValidityBadge } from "../components/common/StatusBadge";

export function ArrangementsPage() {
  const { activeEvent, arrangements, refreshWorkspace, pushToast } = useWorkspace();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={<History className="w-6 h-6" />}
        title="No Active Event"
        description="Select or create an event to manage arrangement versions."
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

  const handleActivate = async (arrangementId: string) => {
    try {
      await api.activateArrangement(activeEvent.event_id, arrangementId);
      await refreshWorkspace(activeEvent.event_id);
      pushToast("success", `Switched active arrangement to ${arrangementId}.`);
    } catch (err) {
      pushToast("error", formatApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Arrangement History & Versions</h1>
        <p className="text-sm text-slate-600">
          Each generation saves an immutable arrangement version. Switch between valid versions
          at any time.
        </p>
      </div>

      {arrangements.length === 0 ? (
        <EmptyState
          icon={<History className="w-6 h-6" />}
          title="No Saved Arrangements Yet"
          description="Generate a seating arrangement to create Version 1."
          action={
            <Link
              to="/seating"
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
              style={{ backgroundColor: COLORS.glacierBlue }}
            >
              Open Seating Chart
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {arrangements.map((arr) => {
            const isActive = activeEvent.active_arrangement_id === arr.arrangement_id;
            return (
              <div
                key={arr.arrangement_id}
                className="rounded-xl border p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                style={{
                  backgroundColor: COLORS.snowWhite,
                  borderColor: isActive ? COLORS.glacierBlue : COLORS.silver,
                }}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-base font-bold">
                      {arr.arrangement_id} (Version {arr.version})
                    </span>
                    <ValidityBadge
                      isValid={arr.status === "valid"}
                      violationsCount={arr.constraint_violations}
                    />
                    {isActive && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-900 border border-sky-200">
                        <CheckCircle2 className="w-3 h-3" /> Active
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-slate-600">
                    <span>Score: <strong>{arr.preference_score}/100</strong></span>
                    <span>Assigned: <strong>{arr.assigned_guests}/{arr.total_guests}</strong></span>
                    <span>Tables used: <strong>{arr.tables_used}</strong></span>
                    <span>Created: {new Date(arr.created_at).toLocaleString()}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => void handleActivate(arr.arrangement_id)}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white"
                      style={{ backgroundColor: COLORS.glacierBlue }}
                    >
                      Set as Active
                    </button>
                  )}
                  <Link
                    to="/seating"
                    className="px-3.5 py-2 rounded-lg text-xs font-medium border bg-white hover:bg-slate-50"
                    style={{ borderColor: COLORS.silver }}
                  >
                    View Chart
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
