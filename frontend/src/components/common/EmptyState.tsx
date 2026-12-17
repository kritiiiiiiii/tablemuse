import type { ReactNode } from "react";
import { COLORS } from "../../theme/tokens";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div
      className="rounded-xl border p-10 text-center flex flex-col items-center justify-center shadow-sm"
      style={{ backgroundColor: COLORS.snowWhite, borderColor: COLORS.silver }}
    >
      <div
        className="w-12 h-12 rounded-full flex items-center justify-center mb-4"
        style={{ backgroundColor: COLORS.frostWhite, color: COLORS.glacierBlue }}
      >
        {icon}
      </div>
      <h3 className="text-lg font-semibold mb-1.5" style={{ color: COLORS.midnightNavy }}>
        {title}
      </h3>
      <p className="text-sm text-slate-600 max-w-md mb-5">{description}</p>
      {action}
    </div>
  );
}
