// Barvy pro grafy (Recharts). SVG atributy neumí spolehlivě číst CSS
// proměnné, proto jsou tady jako konstanty - musí odpovídat paletě
// v src/app/globals.css (:root).

export const CHART = {
  grid: "#e3e6eb",
  axis: "#6b7280",
  accent: "#2563eb",
  green: "#16a34a",
  red: "#dc2626",
  tooltip: {
    background: "#ffffff",
    border: "1px solid #e3e6eb",
    borderRadius: 10,
    fontSize: 12,
    color: "#111827",
    boxShadow: "0 4px 12px rgba(17, 24, 39, 0.08)",
  },
} as const;
