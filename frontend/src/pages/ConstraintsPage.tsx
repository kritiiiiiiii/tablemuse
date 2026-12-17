import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Trash2, SlidersHorizontal, Save } from "lucide-react";
import { COLORS } from "../theme/tokens";
import { api } from "../services/api";
import { formatApiError, useWorkspace } from "../hooks/useEventWorkspace";
import { EmptyState } from "../components/common/EmptyState";
import { ZoneBadge } from "../components/common/StatusBadge";
import type { ConstraintsPayload, TableZone } from "../types/seating";

const ZONES: TableZone[] = ["VIP", "Warm", "Sheltered", "Standard"];

export function ConstraintsPage() {
  const { activeEvent, guests, refreshWorkspace, pushToast } = useWorkspace();
  const [constraints, setConstraints] = useState<ConstraintsPayload>({
    together: [],
    separate: [],
    preferred_zones: {},
  });
  const [saving, setSaving] = useState(false);

  // Builders
  const [selectedTogether, setSelectedTogether] = useState<string[]>([]);
  const [sepA, setSepA] = useState("");
  const [sepB, setSepB] = useState("");
  const [prefGuest, setPrefGuest] = useState("");
  const [prefZones, setPrefZones] = useState<TableZone[]>(["Warm"]);

  useEffect(() => {
    if (activeEvent) {
      setConstraints({
        together: activeEvent.constraints.together ?? [],
        separate: activeEvent.constraints.separate ?? [],
        preferred_zones: activeEvent.constraints.preferred_zones ?? {},
      });
    }
  }, [activeEvent]);

  if (!activeEvent) {
    return (
      <EmptyState
        icon={<SlidersHorizontal className="w-6 h-6" />}
        title="No Active Event"
        description="Select or create an event before defining seating constraints."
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

  const guestMap = new Map(guests.map((g) => [g.guest_id, g]));
  const guestLabel = (gid: string) => {
    const g = guestMap.get(gid);
    return g ? `${g.name} (${gid})` : gid;
  };

  const persist = async (next: ConstraintsPayload) => {
    setSaving(true);
    try {
      await api.saveConstraints(activeEvent.event_id, next);
      setConstraints(next);
      await refreshWorkspace(activeEvent.event_id);
      pushToast("success", "Saved seating constraints.");
    } catch (err) {
      pushToast("error", formatApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAddTogether = () => {
    if (selectedTogether.length < 2) {
      pushToast("error", "Select at least 2 guests for a together group.");
      return;
    }
    const next: ConstraintsPayload = {
      ...constraints,
      together: [...constraints.together, selectedTogether],
    };
    setSelectedTogether([]);
    void persist(next);
  };

  const handleAddSeparate = () => {
    if (!sepA || !sepB || sepA === sepB) {
      pushToast("error", "Choose two distinct guests to keep separate.");
      return;
    }
    const next: ConstraintsPayload = {
      ...constraints,
      separate: [...constraints.separate, [sepA, sepB]],
    };
    setSepA("");
    setSepB("");
    void persist(next);
  };

  const handleAddPrefZone = () => {
    if (!prefGuest || prefZones.length === 0) {
      pushToast("error", "Choose a guest and at least one preferred zone.");
      return;
    }
    const next: ConstraintsPayload = {
      ...constraints,
      preferred_zones: {
        ...constraints.preferred_zones,
        [prefGuest]: prefZones,
      },
    };
    setPrefGuest("");
    void persist(next);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Seating Constraints</h1>
          <p className="text-sm text-slate-600">
            Hard rules (together / separate) are strictly enforced; zone preferences guide soft scoring.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void persist(constraints)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
          style={{ backgroundColor: COLORS.glacierBlue }}
        >
          <Save className="w-4 h-4" />
          {saving ? "Saving..." : "Validate & Save Constraints"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Together Groups */}
        <section
          className="rounded-xl border p-5 shadow-sm space-y-4"
          style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
        >
          <h2 className="text-base font-semibold">Must Sit Together (Hard)</h2>
          <div>
            <label htmlFor="together-multi-select" className="block text-xs font-medium mb-1">
              Hold Ctrl/Cmd to select 2+ guests
            </label>
            <select
              id="together-multi-select"
              multiple
              value={selectedTogether}
              onChange={(e) =>
                setSelectedTogether(
                  Array.from(e.target.selectedOptions, (opt) => opt.value)
                )
              }
              className="w-full h-36 rounded-lg border p-2 text-xs bg-white"
              style={{ borderColor: COLORS.silver }}
            >
              {guests.map((g) => (
                <option key={g.guest_id} value={g.guest_id}>
                  {g.name} ({g.guest_id})
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleAddTogether}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
            style={{ backgroundColor: COLORS.midnightNavy }}
          >
            <Plus className="w-3.5 h-3.5" /> Add Together Group
          </button>

          <ul className="space-y-2 pt-2 border-t border-slate-200">
            {constraints.together.map((grp, idx) => (
              <li
                key={idx}
                className="flex items-start justify-between gap-2 text-xs rounded-lg p-2.5 bg-white border border-slate-200"
              >
                <span>{grp.map(guestLabel).join(", ")}</span>
                <button
                  type="button"
                  aria-label={`Remove together group ${idx + 1}`}
                  onClick={() =>
                    void persist({
                      ...constraints,
                      together: constraints.together.filter((_, i) => i !== idx),
                    })
                  }
                  className="text-rose-600 hover:text-rose-800 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
            {constraints.together.length === 0 && (
              <li className="text-xs text-slate-400">No together groups defined.</li>
            )}
          </ul>
        </section>

        {/* Separate Pairs */}
        <section
          className="rounded-xl border p-5 shadow-sm space-y-4"
          style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
        >
          <h2 className="text-base font-semibold">Must Sit Separately (Hard)</h2>
          <div className="space-y-2.5">
            <select
              value={sepA}
              onChange={(e) => setSepA(e.target.value)}
              aria-label="First guest to separate"
              className="w-full rounded-lg border px-3 py-2 text-xs bg-white"
              style={{ borderColor: COLORS.silver }}
            >
              <option value="">Select first guest...</option>
              {guests.map((g) => (
                <option key={g.guest_id} value={g.guest_id}>
                  {g.name} ({g.guest_id})
                </option>
              ))}
            </select>
            <select
              value={sepB}
              onChange={(e) => setSepB(e.target.value)}
              aria-label="Second guest to separate"
              className="w-full rounded-lg border px-3 py-2 text-xs bg-white"
              style={{ borderColor: COLORS.silver }}
            >
              <option value="">Select second guest...</option>
              {guests.map((g) => (
                <option key={g.guest_id} value={g.guest_id}>
                  {g.name} ({g.guest_id})
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleAddSeparate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
            style={{ backgroundColor: COLORS.midnightNavy }}
          >
            <Plus className="w-3.5 h-3.5" /> Add Separate Pair
          </button>

          <ul className="space-y-2 pt-2 border-t border-slate-200">
            {constraints.separate.map((pair, idx) => (
              <li
                key={idx}
                className="flex items-center justify-between gap-2 text-xs rounded-lg p-2.5 bg-white border border-slate-200"
              >
                <span>
                  {guestLabel(pair[0])} ≠ {guestLabel(pair[1])}
                </span>
                <button
                  type="button"
                  aria-label={`Remove separate rule ${idx + 1}`}
                  onClick={() =>
                    void persist({
                      ...constraints,
                      separate: constraints.separate.filter((_, i) => i !== idx),
                    })
                  }
                  className="text-rose-600 hover:text-rose-800 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
            {constraints.separate.length === 0 && (
              <li className="text-xs text-slate-400">No separation rules defined.</li>
            )}
          </ul>
        </section>

        {/* Preferred Zones */}
        <section
          className="rounded-xl border p-5 shadow-sm space-y-4"
          style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
        >
          <h2 className="text-base font-semibold">Preferred Zones (Soft)</h2>
          <div className="space-y-3">
            <select
              value={prefGuest}
              onChange={(e) => setPrefGuest(e.target.value)}
              aria-label="Guest for preferred zone"
              className="w-full rounded-lg border px-3 py-2 text-xs bg-white"
              style={{ borderColor: COLORS.silver }}
            >
              <option value="">Select guest...</option>
              {guests.map((g) => (
                <option key={g.guest_id} value={g.guest_id}>
                  {g.name} ({g.guest_id})
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-2">
              {ZONES.map((z) => {
                const checked = prefZones.includes(z);
                return (
                  <label key={z} className="inline-flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setPrefZones((prev) =>
                          checked ? prev.filter((item) => item !== z) : [...prev, z]
                        )
                      }
                    />
                    {z}
                  </label>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            onClick={handleAddPrefZone}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
            style={{ backgroundColor: COLORS.midnightNavy }}
          >
            <Plus className="w-3.5 h-3.5" /> Set Zone Preference
          </button>

          <ul className="space-y-2 pt-2 border-t border-slate-200">
            {Object.entries(constraints.preferred_zones).map(([gid, zones]) => (
              <li
                key={gid}
                className="flex items-center justify-between gap-2 text-xs rounded-lg p-2.5 bg-white border border-slate-200"
              >
                <div className="space-y-1">
                  <div className="font-medium">{guestLabel(gid)}</div>
                  <div className="flex flex-wrap gap-1">
                    {zones.map((z) => (
                      <ZoneBadge key={z} zone={z} />
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Remove preferred zone for ${gid}`}
                  onClick={() => {
                    const nextPrefs = { ...constraints.preferred_zones };
                    delete nextPrefs[gid];
                    void persist({ ...constraints, preferred_zones: nextPrefs });
                  }}
                  className="text-rose-600 hover:text-rose-800 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
            {Object.keys(constraints.preferred_zones).length === 0 && (
              <li className="text-xs text-slate-400">No zone preferences defined.</li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
