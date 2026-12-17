import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Plus, Trash2, Pencil, Grid2X2, Accessibility } from "lucide-react";
import { COLORS } from "../theme/tokens";
import { api } from "../services/api";
import { formatApiError, useWorkspace } from "../hooks/useEventWorkspace";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { EmptyState } from "../components/common/EmptyState";
import { ZoneBadge } from "../components/common/StatusBadge";
import type { TableItem, TableZone } from "../types/seating";

const ZONES: TableZone[] = ["VIP", "Warm", "Sheltered", "Standard"];

export function TablesPage() {
  const { activeEvent, tables, refreshWorkspace, pushToast } = useWorkspace();

  const [editing, setEditing] = useState<TableItem | null>(null);
  const [tableName, setTableName] = useState("");
  const [capacity, setCapacity] = useState(10);
  const [zone, setZone] = useState<TableZone>("Standard");
  const [isAccessible, setIsAccessible] = useState(false);
  const [locX, setLocX] = useState(160);
  const [locY, setLocY] = useState(140);
  const [deleteTarget, setDeleteTarget] = useState<TableItem | null>(null);

  if (!activeEvent) {
    return (
      <EmptyState
        icon={<Grid2X2 className="w-6 h-6" />}
        title="No Active Event"
        description="Select or create an event before configuring venue tables."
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

  const resetForm = () => {
    setEditing(null);
    setTableName("");
    setCapacity(10);
    setZone("Standard");
    setIsAccessible(false);
    setLocX(160 + (tables.length % 4) * 200);
    setLocY(120 + Math.floor(tables.length / 4) * 150);
  };

  const handleEdit = (t: TableItem) => {
    setEditing(t);
    setTableName(t.table_name);
    setCapacity(t.capacity);
    setZone(t.zone);
    setIsAccessible(t.is_accessible);
    setLocX(t.location_x);
    setLocY(t.location_y);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!tableName.trim() || capacity < 1) {
      pushToast("error", "Table name and capacity >= 1 are required.");
      return;
    }
    try {
      if (editing) {
        await api.updateTable(activeEvent.event_id, editing.table_id, {
          table_name: tableName.trim(),
          capacity,
          zone,
          is_accessible: isAccessible,
          location_x: locX,
          location_y: locY,
        });
        pushToast("success", `Updated table "${tableName.trim()}".`);
      } else {
        await api.createTable(activeEvent.event_id, {
          table_name: tableName.trim(),
          capacity,
          zone,
          is_accessible: isAccessible,
          location_x: locX,
          location_y: locY,
        });
        pushToast("success", `Added table "${tableName.trim()}".`);
      }
      resetForm();
      await refreshWorkspace(activeEvent.event_id);
    } catch (err) {
      pushToast("error", formatApiError(err));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteTable(activeEvent.event_id, deleteTarget.table_id);
      pushToast("success", `Deleted table "${deleteTarget.table_name}".`);
      setDeleteTarget(null);
      await refreshWorkspace(activeEvent.event_id);
    } catch (err) {
      pushToast("error", formatApiError(err));
      setDeleteTarget(null);
    }
  };

  const totalSeats = tables.reduce((sum, t) => sum + t.capacity, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">
            Tables & Zones ({tables.length} tables · {totalSeats} seats)
          </h1>
          <p className="text-sm text-slate-600">
            Configure table capacities, zones, accessibility, and floorplan coordinates.
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-xl border p-5 shadow-sm space-y-4"
        style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
      >
        <h2 className="text-base font-semibold">
          {editing ? `Edit Table (${editing.table_id})` : "Add Venue Table"}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-2">
            <label htmlFor="table-name-input" className="block text-xs font-medium mb-1">
              Table Name *
            </label>
            <input
              id="table-name-input"
              type="text"
              required
              value={tableName}
              onChange={(e) => setTableName(e.target.value)}
              placeholder="e.g., Imperial Lotus (VIP 1)"
              className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
              style={{ borderColor: COLORS.silver }}
            />
          </div>
          <div>
            <label htmlFor="table-cap-input" className="block text-xs font-medium mb-1">
              Capacity *
            </label>
            <input
              id="table-cap-input"
              type="number"
              min={1}
              max={100}
              required
              value={capacity}
              onChange={(e) => setCapacity(Number(e.target.value))}
              className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
              style={{ borderColor: COLORS.silver }}
            />
          </div>
          <div>
            <label htmlFor="table-zone-select" className="block text-xs font-medium mb-1">
              Zone
            </label>
            <select
              id="table-zone-select"
              value={zone}
              onChange={(e) => setZone(e.target.value as TableZone)}
              className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
              style={{ borderColor: COLORS.silver }}
            >
              {ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={isAccessible}
                onChange={(e) => setIsAccessible(e.target.checked)}
              />
              Wheelchair Accessible
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 items-end">
          <div>
            <label htmlFor="table-x-input" className="block text-xs font-medium mb-1">
              Chart X
            </label>
            <input
              id="table-x-input"
              type="number"
              value={locX}
              onChange={(e) => setLocX(Number(e.target.value))}
              className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
              style={{ borderColor: COLORS.silver }}
            />
          </div>
          <div>
            <label htmlFor="table-y-input" className="block text-xs font-medium mb-1">
              Chart Y
            </label>
            <input
              id="table-y-input"
              type="number"
              value={locY}
              onChange={(e) => setLocY(Number(e.target.value))}
              className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
              style={{ borderColor: COLORS.silver }}
            />
          </div>
          <div className="col-span-2 flex gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white"
              style={{ backgroundColor: COLORS.glacierBlue }}
            >
              <Plus className="w-4 h-4" />
              {editing ? "Save Table" : "Add Table"}
            </button>
            {editing && (
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2 rounded-lg text-sm font-medium border bg-white"
                style={{ borderColor: COLORS.silver }}
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </form>

      {tables.length === 0 ? (
        <EmptyState
          icon={<Grid2X2 className="w-6 h-6" />}
          title="No Venue Tables Configured"
          description="Add tables with capacities, zones, and accessibility flags to build your floorplan."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {tables.map((t) => (
            <div
              key={t.table_id}
              className="rounded-xl border p-4 shadow-sm flex flex-col justify-between gap-3"
              style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-slate-500">{t.table_id}</div>
                    <h3 className="text-base font-semibold">{t.table_name}</h3>
                  </div>
                  <ZoneBadge zone={t.zone} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <span>Capacity: <strong>{t.capacity}</strong></span>
                  <span>Pos: ({t.location_x}, {t.location_y})</span>
                  {t.is_accessible && (
                    <span className="inline-flex items-center gap-1 text-indigo-800 font-medium">
                      <Accessibility className="w-3.5 h-3.5" /> Accessible
                    </span>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => handleEdit(t)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border bg-white hover:bg-slate-50"
                  style={{ borderColor: COLORS.silver }}
                >
                  <Pencil className="w-3 h-3" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(t)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100"
                >
                  <Trash2 className="w-3 h-3" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Table"
        message={`Delete table "${deleteTarget?.table_name}" (${deleteTarget?.table_id})? Tables with guests seated in the active arrangement cannot be deleted until reassigned.`}
        confirmLabel="Delete Table"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
