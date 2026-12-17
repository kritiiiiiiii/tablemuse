import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Trash2, Sparkles, Check, Pencil } from "lucide-react";
import { COLORS } from "../theme/tokens";
import { api } from "../services/api";
import { seedSharmaWeddingDemo } from "../data/demoLoader";
import { formatApiError, useWorkspace } from "../hooks/useEventWorkspace";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import type { EventItem } from "../types/seating";

export function EventsPage() {
  const navigate = useNavigate();
  const {
    events,
    activeEvent,
    selectEvent,
    refreshEvents,
    refreshWorkspace,
    pushToast,
  } = useWorkspace();

  const [eventName, setEventName] = useState("");
  const [venueName, setVenueName] = useState("");
  const [eventDate, setEventDate] = useState("2026-12-20");
  const [submitting, setSubmitting] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [editing, setEditing] = useState<EventItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editVenue, setEditVenue] = useState("");
  const [editDate, setEditDate] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!eventName.trim() || !venueName.trim() || !eventDate.trim()) {
      pushToast("error", "Please fill in event name, venue, and date.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await api.createEvent({
        event_name: eventName.trim(),
        venue_name: venueName.trim(),
        event_date: eventDate.trim(),
      });
      setEventName("");
      setVenueName("");
      await refreshEvents(created.event_id);
      pushToast("success", `Created event "${created.event_name}".`);
    } catch (err) {
      pushToast("error", formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = (ev: EventItem) => {
    setEditing(ev);
    setEditName(ev.event_name);
    setEditVenue(ev.venue_name);
    setEditDate(ev.event_date);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await api.updateEvent(editing.event_id, {
        event_name: editName.trim(),
        venue_name: editVenue.trim(),
        event_date: editDate.trim(),
      });
      setEditing(null);
      await refreshEvents(editing.event_id);
      await refreshWorkspace(editing.event_id);
      pushToast("success", "Updated event details.");
    } catch (err) {
      pushToast("error", formatApiError(err));
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteEvent(deleteTarget.event_id);
      pushToast("success", `Deleted event "${deleteTarget.event_name}".`);
      setDeleteTarget(null);
      await refreshEvents();
    } catch (err) {
      pushToast("error", formatApiError(err));
    }
  };

  const handleLoadSharmaDemo = async () => {
    setSeeding(true);
    try {
      const ev = await seedSharmaWeddingDemo(true);
      await refreshEvents(ev.event_id);
      pushToast("success", `Loaded "${ev.event_name}" demo (120 guests, 14 tables).`);
      navigate("/dashboard");
    } catch (err) {
      pushToast("error", formatApiError(err));
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Events</h1>
          <p className="text-sm text-slate-600">
            Create isolated wedding events or load the 120-guest Sharma Wedding demonstration.
          </p>
        </div>
        <button
          type="button"
          disabled={seeding}
          onClick={() => void handleLoadSharmaDemo()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white shadow-sm disabled:opacity-60"
          style={{ backgroundColor: COLORS.midnightNavy }}
        >
          <Sparkles className="w-4 h-4" style={{ color: COLORS.champagne }} />
          {seeding ? "Loading Demo..." : "Load Sharma Wedding Demo"}
        </button>
      </div>

      {/* Create Event Form */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="rounded-xl border p-5 shadow-sm space-y-4"
        style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
      >
        <h2 className="text-base font-semibold">Create New Event</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="event-name-input" className="block text-xs font-medium mb-1">
              Event Name *
            </label>
            <input
              id="event-name-input"
              type="text"
              required
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              placeholder="e.g., The Sharma Wedding"
              className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
              style={{ borderColor: COLORS.silver }}
            />
          </div>
          <div>
            <label htmlFor="venue-name-input" className="block text-xs font-medium mb-1">
              Venue Name *
            </label>
            <input
              id="venue-name-input"
              type="text"
              required
              value={venueName}
              onChange={(e) => setVenueName(e.target.value)}
              placeholder="e.g., Royal Winter Pavilion"
              className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
              style={{ borderColor: COLORS.silver }}
            />
          </div>
          <div>
            <label htmlFor="event-date-input" className="block text-xs font-medium mb-1">
              Event Date *
            </label>
            <input
              id="event-date-input"
              type="date"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
              style={{ borderColor: COLORS.silver }}
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
          style={{ backgroundColor: COLORS.glacierBlue }}
        >
          <Plus className="w-4 h-4" />
          {submitting ? "Creating..." : "Create Event"}
        </button>
      </form>

      {/* Edit Event Inline Modal */}
      {editing && (
        <form
          onSubmit={(e) => void handleSaveEdit(e)}
          className="rounded-xl border p-5 shadow-sm space-y-4"
          style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.glacierBlue }}
        >
          <h2 className="text-base font-semibold">Edit Event: {editing.event_name}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              aria-label="Edit event name"
              className="rounded-lg border px-3 py-2 text-sm bg-white"
              style={{ borderColor: COLORS.silver }}
            />
            <input
              type="text"
              required
              value={editVenue}
              onChange={(e) => setEditVenue(e.target.value)}
              aria-label="Edit venue name"
              className="rounded-lg border px-3 py-2 text-sm bg-white"
              style={{ borderColor: COLORS.silver }}
            />
            <input
              type="date"
              required
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              aria-label="Edit event date"
              className="rounded-lg border px-3 py-2 text-sm bg-white"
              style={{ borderColor: COLORS.silver }}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
              style={{ backgroundColor: COLORS.glacierBlue }}
            >
              Save Changes
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 rounded-lg text-sm font-medium border bg-white"
              style={{ borderColor: COLORS.silver }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Events List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {events.map((ev) => {
          const isActive = activeEvent?.event_id === ev.event_id;
          return (
            <div
              key={ev.event_id}
              className="rounded-xl border p-5 shadow-sm flex flex-col justify-between gap-4"
              style={{
                backgroundColor: COLORS.snowWhite,
                borderColor: isActive ? COLORS.glacierBlue : COLORS.silver,
              }}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold">{ev.event_name}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {ev.venue_name} · {ev.event_date}
                    </p>
                  </div>
                  {isActive && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      <Check className="w-3 h-3" /> Active
                    </span>
                  )}
                </div>
                <div className="mt-3 flex gap-4 text-xs text-slate-600">
                  <span>ID: {ev.event_id}</span>
                  <span>Guests: {ev.total_guests}</span>
                  <span>
                    Arrangement: {ev.active_arrangement_id ?? "None"}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-200">
                {!isActive && (
                  <button
                    type="button"
                    onClick={() => selectEvent(ev.event_id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
                    style={{ backgroundColor: COLORS.glacierBlue }}
                  >
                    Select Event
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleStartEdit(ev)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border bg-white hover:bg-slate-50"
                  style={{ borderColor: COLORS.silver }}
                >
                  <Pencil className="w-3 h-3" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(ev)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100"
                >
                  <Trash2 className="w-3 h-3" /> Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Event"
        message={`Permanently delete "${deleteTarget?.event_name}" along with all its guests, tables, arrangements, and assignments?`}
        confirmLabel="Delete Event"
        onConfirm={() => void handleDeleteConfirm()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
