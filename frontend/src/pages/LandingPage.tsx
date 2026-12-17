import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Sparkles,
  Users,
  Grid2X2,
  SlidersHorizontal,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { BRAND, COLORS } from "../theme/tokens";
import { seedSharmaWeddingDemo } from "../data/demoLoader";
import { formatApiError, useWorkspace } from "../hooks/useEventWorkspace";

export function LandingPage() {
  const navigate = useNavigate();
  const { refreshEvents, pushToast } = useWorkspace();
  const [seeding, setSeeding] = useState(false);

  const handleLoadDemo = async () => {
    setSeeding(true);
    try {
      const ev = await seedSharmaWeddingDemo(true);
      await refreshEvents(ev.event_id);
      pushToast(
        "success",
        `Loaded "${ev.event_name}" with 120 guests, 14 tables, and generated initial seating.`
      );
      navigate("/seating");
    } catch (err) {
      pushToast("error", formatApiError(err));
    } finally {
      setSeeding(false);
    }
  };

  const steps = [
    {
      icon: Users,
      title: "1. Guests & CSV Import",
      desc: "Manage family groups, elderly comfort, wheelchair needs, VIP flags, and bulk CSV validation.",
    },
    {
      icon: Grid2X2,
      title: "2. Venue Tables & Zones",
      desc: "Configure table capacities, VIP/Warm/Sheltered/Standard zones, accessibility, and floorplan coordinates.",
    },
    {
      icon: SlidersHorizontal,
      title: "3. Deterministic Seating",
      desc: "Enforce mandatory together, separate, and accessibility rules while scoring soft preferences 0–100.",
    },
  ];

  return (
    <div className="space-y-8">
      <section
        className="rounded-2xl border p-8 sm:p-10 shadow-sm"
        style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
      >
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold mb-4 border"
          style={{
            backgroundColor: COLORS.frostWhite,
            borderColor: COLORS.iceBlue,
            color: COLORS.midnightNavy,
          }}
        >
          <Sparkles className="w-3.5 h-3.5" style={{ color: COLORS.glacierBlue }} />
          {BRAND.team} · Wedding & Event Seating Platform
        </div>

        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-3">
          {BRAND.name}
        </h1>
        <p className="text-lg font-medium mb-4" style={{ color: COLORS.glacierBlue }}>
          {BRAND.tagline}
        </p>
        <p className="text-sm sm:text-base text-slate-600 max-w-2xl mb-7 leading-relaxed">
          Arrange 100–400 guests effortlessly around real family dynamics, accessibility needs,
          table capacities, and comfort zones—using a deterministic, verifiable constraint
          engine with interactive chart editing and arrangement versioning.
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleLoadDemo()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white shadow-sm disabled:opacity-60"
            style={{ backgroundColor: COLORS.midnightNavy }}
          >
            <Sparkles className="w-4 h-4" style={{ color: COLORS.champagne }} />
            {seeding ? "Loading The Sharma Wedding..." : "Launch Sharma Wedding Demo (120 Guests)"}
          </button>

          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white shadow-sm"
            style={{ backgroundColor: COLORS.glacierBlue }}
          >
            Open Organizer Workspace
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => navigate("/events")}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium border bg-white hover:bg-slate-50"
            style={{ borderColor: COLORS.silver, color: COLORS.midnightNavy }}
          >
            Create New Event
          </button>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {steps.map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="rounded-xl border p-6 shadow-sm"
            style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
          >
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center mb-4"
              style={{ backgroundColor: COLORS.frostWhite, color: COLORS.glacierBlue }}
            >
              <Icon className="w-5 h-5" />
            </div>
            <h2 className="text-base font-semibold mb-1.5">{title}</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{desc}</p>
          </div>
        ))}
      </section>

      <section
        className="rounded-xl border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.iceBlue }}
      >
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold">Hard-Constraint Guarantee</h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Every generated or manually edited arrangement is verified against capacity,
              wheelchair accessibility, together groups, and separation rules before saving.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate("/seating")}
          className="text-xs font-semibold px-4 py-2 rounded-lg border bg-white hover:bg-slate-50 shrink-0"
          style={{ borderColor: COLORS.silver }}
        >
          View Seating Chart
        </button>
      </section>
    </div>
  );
}
