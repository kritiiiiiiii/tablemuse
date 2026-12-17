import { CheckCircle2, AlertTriangle } from "lucide-react";
import { ZONE_BADGE_STYLES } from "../../theme/tokens";
import type { TableZone } from "../../types/seating";

export function ZoneBadge({ zone }: { zone: TableZone }) {
  const style = ZONE_BADGE_STYLES[zone] ?? ZONE_BADGE_STYLES.Standard;
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border"
      style={{
        backgroundColor: style.bg,
        color: style.text,
        borderColor: style.border,
      }}
    >
      {zone}
    </span>
  );
}

export function ValidityBadge({
  isValid,
  violationsCount,
}: {
  isValid: boolean;
  violationsCount?: number;
}) {
  if (isValid) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Valid Arrangement
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-200">
      <AlertTriangle className="w-3.5 h-3.5" />
      Invalid{typeof violationsCount === "number" ? ` (${violationsCount})` : ""}
    </span>
  );
}
