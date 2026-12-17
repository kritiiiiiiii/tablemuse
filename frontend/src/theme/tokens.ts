/**
 * Centralised TableMuse brand & Frosted Winter design tokens.
 * Changing brand identity or palette requires editing this file only.
 */
export const BRAND = {
  name: "TableMuse",
  tagline: "Intelligent Seating. Thoughtful Celebrations.",
  team: "FrostByte",
} as const;

export const COLORS = {
  midnightNavy: "#172B43",
  glacierBlue: "#7598B8",
  iceBlue: "#B9D0E3",
  frostWhite: "#E8EFF5",
  snowWhite: "#F8FAFC",
  silver: "#A8B2C0",
  champagne: "#D7C8B3",
} as const;

export const ZONE_BADGE_STYLES: Record<
  "VIP" | "Warm" | "Sheltered" | "Standard",
  { bg: string; text: string; border: string }
> = {
  VIP: { bg: "#F4EFE8", text: "#172B43", border: "#D7C8B3" },
  Warm: { bg: "#EDF3F8", text: "#172B43", border: "#7598B8" },
  Sheltered: { bg: "#E8EFF5", text: "#172B43", border: "#B9D0E3" },
  Standard: { bg: "#F8FAFC", text: "#475569", border: "#A8B2C0" },
};
