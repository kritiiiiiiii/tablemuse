import { useState } from "react";
import { Link } from "react-router-dom";
import { FileDown, ShieldCheck } from "lucide-react";
import { COLORS } from "../theme/tokens";
import { api } from "../services/api";
import { formatApiError, useWorkspace } from "../hooks/useEventWorkspace";
import { EmptyState } from "../components/common/EmptyState";
import { ValidityBadge } from "../components/common/StatusBadge";

export function ExportPage() {
  const { activeEvent, arrangements, validation, refreshWorkspace, pushToast } =
    useWorkspace();
  const [selectedArrId, setSelectedArrId] = useState<string>("");
  const [downloading, setDownloading] = useState(false);

  if (!activeEvent) {
    return (
      <EmptyState
        icon={<FileDown className="w-6 h-6" />}
        title="No Active Event"
        description="Select an event to validate and export seating arrangements."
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

  const targetArrangementId =
    selectedArrId || activeEvent.active_arrangement_id || "";

  const handleRevalidate = async () => {
    try {
      await api.validateArrangement(
        activeEvent.event_id,
        targetArrangementId || undefined
      );
      await refreshWorkspace(activeEvent.event_id);
      pushToast("success", "Validation completed against all hard constraints.");
    } catch (err) {
      pushToast("error", formatApiError(err));
    }
  };

  const handleExportCsv = async () => {
    if (!targetArrangementId) {
      pushToast("error", "Generate a seating arrangement before exporting.");
      return;
    }
    setDownloading(true);
    try {
      const csvText = await api.exportCsvText(
        activeEvent.event_id,
        targetArrangementId
      );
      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${activeEvent.event_id}_${targetArrangementId}_seating.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      pushToast("success", `Exported ${targetArrangementId} seating CSV.`);
    } catch (err) {
      pushToast("error", formatApiError(err));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Validation & Export</h1>
          <p className="text-sm text-slate-600">
            Verify all hard seating constraints and download CSV assignments.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={!targetArrangementId}
            onClick={() => void handleRevalidate()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border bg-white hover:bg-slate-50 disabled:opacity-50"
            style={{ borderColor: COLORS.silver }}
          >
            <ShieldCheck className="w-4 h-4" /> Run Validation
          </button>
          <button
            type="button"
            disabled={downloading || !targetArrangementId}
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
            style={{ backgroundColor: COLORS.glacierBlue }}
          >
            <FileDown className="w-4 h-4" />
            {downloading ? "Exporting..." : "Export CSV"}
          </button>
        </div>
      </div>

      {arrangements.length > 0 && (
        <div
          className="rounded-xl border p-4 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3"
          style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
        >
          <label htmlFor="export-arr-select" className="text-xs font-semibold">
            Arrangement Version to Export:
          </label>
          <select
            id="export-arr-select"
            value={targetArrangementId}
            onChange={(e) => setSelectedArrId(e.target.value)}
            className="rounded-lg border px-3 py-1.5 text-sm bg-white"
            style={{ borderColor: COLORS.silver }}
          >
            {arrangements.map((a) => (
              <option key={a.arrangement_id} value={a.arrangement_id}>
                {a.arrangement_id} (v{a.version} · Score {a.preference_score}/100)
              </option>
            ))}
          </select>
        </div>
      )}

      {!validation ? (
        <EmptyState
          icon={<ShieldCheck className="w-6 h-6" />}
          title="No Arrangement Generated"
          description="Generate a seating arrangement to view validation metrics and export CSV plans."
        />
      ) : (
        <div
          className="rounded-xl border p-6 shadow-sm space-y-5"
          style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Validation Summary</h2>
            <ValidityBadge
              isValid={validation.is_valid}
              violationsCount={validation.constraint_violations}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              ["Total Guests", validation.total_guests],
              ["Assigned Guests", validation.assigned_guests],
              ["Unassigned Guests", validation.unassigned_guests],
              ["Total Tables", validation.total_tables],
              ["Occupied Seats", validation.occupied_seats],
              ["Available Seats", validation.available_seats],
              ["Hard Violations", validation.constraint_violations],
              ["Preference Score", `${validation.preference_score}/100`],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="rounded-lg border p-3 bg-white"
                style={{ borderColor: COLORS.frostWhite }}
              >
                <div className="text-xs text-slate-500">{label}</div>
                <div className="text-lg font-bold mt-0.5">{val}</div>
              </div>
            ))}
          </div>

          {validation.violations.length > 0 && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 space-y-2">
              <h3 className="text-sm font-semibold text-rose-900">
                Hard Constraint Violations
              </h3>
              <ul className="list-disc pl-5 text-xs text-rose-800 space-y-1">
                {validation.violations.map((v, i) => (
                  <li key={i}>
                    <strong>{v.rule}:</strong> {v.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
