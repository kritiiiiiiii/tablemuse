import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Plus, Search, Trash2, Pencil, Upload, Users } from "lucide-react";
import { COLORS } from "../theme/tokens";
import { api } from "../services/api";
import { formatApiError, useWorkspace } from "../hooks/useEventWorkspace";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { EmptyState } from "../components/common/EmptyState";
import type { AttendanceStatus, GuestItem } from "../types/seating";

export function GuestsPage() {
  const { activeEvent, guests, refreshWorkspace, pushToast } = useWorkspace();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const [showForm, setShowForm] = useState(false);
  const [editingGuest, setEditingGuest] = useState<GuestItem | null>(null);
  const [name, setName] = useState("");
  const [groupId, setGroupId] = useState("");
  const [relationship, setRelationship] = useState("");
  const [isElderly, setIsElderly] = useState(false);
  const [wheelchair, setWheelchair] = useState(false);
  const [vipStatus, setVipStatus] = useState(false);
  const [dietaryNotes, setDietaryNotes] = useState("");
  const [attendance, setAttendance] = useState<AttendanceStatus>("confirmed");

  const [deleteTarget, setDeleteTarget] = useState<GuestItem | null>(null);

  const filteredGuests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guests.filter((g) => {
      if (statusFilter !== "all" && g.attendance_status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.guest_id.toLowerCase().includes(q) ||
        g.group_id.toLowerCase().includes(q) ||
        g.relationship.toLowerCase().includes(q)
      );
    });
  }, [guests, search, statusFilter]);

  if (!activeEvent) {
    return (
      <EmptyState
        icon={<Users className="w-6 h-6" />}
        title="Select an Event First"
        description="Choose or create an event before adding or managing guests."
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
    setEditingGuest(null);
    setName("");
    setGroupId("");
    setRelationship("");
    setIsElderly(false);
    setWheelchair(false);
    setVipStatus(false);
    setDietaryNotes("");
    setAttendance("confirmed");
  };

  const openCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const openEdit = (g: GuestItem) => {
    setEditingGuest(g);
    setName(g.name);
    setGroupId(g.group_id);
    setRelationship(g.relationship);
    setIsElderly(g.is_elderly);
    setWheelchair(g.wheelchair_accessible);
    setVipStatus(g.vip_status);
    setDietaryNotes(g.dietary_notes);
    setAttendance(g.attendance_status);
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      pushToast("error", "Guest name is required.");
      return;
    }
    try {
      if (editingGuest) {
        await api.updateGuest(activeEvent.event_id, editingGuest.guest_id, {
          name: name.trim(),
          group_id: groupId.trim(),
          relationship: relationship.trim(),
          is_elderly: isElderly,
          wheelchair_accessible: wheelchair,
          vip_status: vipStatus,
          dietary_notes: dietaryNotes.trim(),
          attendance_status: attendance,
        });
        pushToast("success", `Updated guest "${name.trim()}".`);
      } else {
        await api.createGuest(activeEvent.event_id, {
          name: name.trim(),
          group_id: groupId.trim(),
          relationship: relationship.trim(),
          is_elderly: isElderly,
          wheelchair_accessible: wheelchair,
          vip_status: vipStatus,
          dietary_notes: dietaryNotes.trim(),
          attendance_status: attendance,
        });
        pushToast("success", `Added guest "${name.trim()}".`);
      }
      setShowForm(false);
      resetForm();
      await refreshWorkspace(activeEvent.event_id);
    } catch (err) {
      pushToast("error", formatApiError(err));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteGuest(activeEvent.event_id, deleteTarget.guest_id);
      pushToast("success", `Removed guest "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await refreshWorkspace(activeEvent.event_id);
    } catch (err) {
      pushToast("error", formatApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Guest List ({guests.length})</h1>
          <p className="text-sm text-slate-600">
            Manage guest details, accessibility flags, VIP status, and attendance.
          </p>
        </div>
        <div className="flex gap-2.5">
          <Link
            to="/guests/import"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border bg-white hover:bg-slate-50"
            style={{ borderColor: COLORS.silver }}
          >
            <Upload className="w-4 h-4" /> Import CSV
          </Link>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ backgroundColor: COLORS.glacierBlue }}
          >
            <Plus className="w-4 h-4" /> Add Guest
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-xl border p-5 shadow-sm space-y-4"
          style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.glacierBlue }}
        >
          <h2 className="text-base font-semibold">
            {editingGuest ? `Edit Guest (${editingGuest.guest_id})` : "Add Guest"}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="guest-name-input" className="block text-xs font-medium mb-1">
                Full Name *
              </label>
              <input
                id="guest-name-input"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
                style={{ borderColor: COLORS.silver }}
              />
            </div>
            <div>
              <label htmlFor="guest-group-input" className="block text-xs font-medium mb-1">
                Family / Group ID
              </label>
              <input
                id="guest-group-input"
                type="text"
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                placeholder="e.g., FAM-SHARMA"
                className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
                style={{ borderColor: COLORS.silver }}
              />
            </div>
            <div>
              <label htmlFor="guest-rel-input" className="block text-xs font-medium mb-1">
                Relationship
              </label>
              <input
                id="guest-rel-input"
                type="text"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder="e.g., Bride Family"
                className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
                style={{ borderColor: COLORS.silver }}
              />
            </div>
            <div>
              <label htmlFor="guest-attendance-select" className="block text-xs font-medium mb-1">
                Attendance Status
              </label>
              <select
                id="guest-attendance-select"
                value={attendance}
                onChange={(e) => setAttendance(e.target.value as AttendanceStatus)}
                className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
                style={{ borderColor: COLORS.silver }}
              >
                <option value="confirmed">Confirmed</option>
                <option value="pending">Pending</option>
                <option value="declined">Declined</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label htmlFor="guest-dietary-input" className="block text-xs font-medium mb-1">
                Dietary Notes (informational only)
              </label>
              <input
                id="guest-dietary-input"
                type="text"
                value={dietaryNotes}
                onChange={(e) => setDietaryNotes(e.target.value)}
                placeholder="e.g., Vegetarian, Nut-Free"
                className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
                style={{ borderColor: COLORS.silver }}
              />
            </div>

            <div className="flex flex-wrap gap-5 pt-4">
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={isElderly}
                  onChange={(e) => setIsElderly(e.target.checked)}
                />
                Elderly
              </label>
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={wheelchair}
                  onChange={(e) => setWheelchair(e.target.checked)}
                />
                Wheelchair Accessible
              </label>
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={vipStatus}
                  onChange={(e) => setVipStatus(e.target.checked)}
                />
                VIP
              </label>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
              style={{ backgroundColor: COLORS.glacierBlue }}
            >
              {editingGuest ? "Update Guest" : "Save Guest"}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-4 py-2 rounded-lg text-sm font-medium border bg-white"
              style={{ borderColor: COLORS.silver }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div
        className="rounded-xl border p-4 shadow-sm flex flex-col sm:flex-row gap-3"
        style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, guest ID, group, or relationship..."
            aria-label="Search guests"
            className="w-full rounded-lg border pl-9 pr-3 py-2 text-sm bg-white"
            style={{ borderColor: COLORS.silver }}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by attendance status"
          className="rounded-lg border px-3 py-2 text-sm bg-white"
          style={{ borderColor: COLORS.silver }}
        >
          <option value="all">All Statuses</option>
          <option value="confirmed">Confirmed</option>
          <option value="pending">Pending</option>
          <option value="declined">Declined</option>
        </select>
      </div>

      {filteredGuests.length === 0 ? (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="No Matching Guests"
          description="Add guests manually or import a CSV guest list."
        />
      ) : (
        <div
          className="rounded-xl border shadow-sm overflow-x-auto"
          style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
        >
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-100/70 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Group / Relation</th>
                <th className="px-4 py-3">Needs & Flags</th>
                <th className="px-4 py-3">Dietary</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredGuests.map((g) => (
                <tr key={g.guest_id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-2.5 font-mono text-xs">{g.guest_id}</td>
                  <td className="px-4 py-2.5 font-medium">{g.name}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">
                    <div>{g.group_id || "—"}</div>
                    <div>{g.relationship}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {g.vip_status && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-200">
                          VIP
                        </span>
                      )}
                      {g.is_elderly && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-900 border border-sky-200">
                          Elderly
                        </span>
                      )}
                      {g.wheelchair_accessible && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-900 border border-indigo-200">
                          Wheelchair
                        </span>
                      )}
                      {!g.vip_status && !g.is_elderly && !g.wheelchair_accessible && (
                        <span className="text-xs text-slate-400">Standard</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">
                    {g.dietary_notes || "—"}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${
                        g.attendance_status === "confirmed"
                          ? "bg-emerald-50 text-emerald-800"
                          : g.attendance_status === "declined"
                          ? "bg-rose-50 text-rose-800"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {g.attendance_status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEdit(g)}
                      aria-label={`Edit ${g.name}`}
                      className="p-1.5 rounded hover:bg-slate-200/70 mr-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(g)}
                      aria-label={`Delete ${g.name}`}
                      className="p-1.5 rounded text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Guest"
        message={`Remove "${deleteTarget?.name}" (${deleteTarget?.guest_id}) from this event? Any active seat assignment or constraint references will also be cleaned up.`}
        confirmLabel="Remove Guest"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
