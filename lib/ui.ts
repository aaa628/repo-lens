import type { Layer, Severity } from "./types";

/**
 * Monochrome palette. Layers are greys from white to dim and are told apart mainly by icon
 * (see GraphCanvas `LAYER_ICON`) and label. Red is reserved for alarms: bugs and high severity.
 */
export const LAYER_STYLE: Record<Layer, { label: string; color: string; bg: string }> = {
  frontend: { label: "Frontend", color: "#ffffff", bg: "rgba(255,255,255,0.10)" },
  api: { label: "API", color: "#d6d6d6", bg: "rgba(255,255,255,0.08)" },
  logic: { label: "Logic", color: "#b0b0b0", bg: "rgba(255,255,255,0.06)" },
  data: { label: "Data", color: "#8e8e8e", bg: "rgba(255,255,255,0.05)" },
  config: { label: "Config", color: "#6a6a6a", bg: "rgba(255,255,255,0.035)" },
};

export const SEVERITY_STYLE: Record<Severity, { label: string; color: string; bg: string }> = {
  high: { label: "High", color: "#ff2a2a", bg: "rgba(255,42,42,0.14)" },
  medium: { label: "Medium", color: "#f2f2f2", bg: "rgba(255,255,255,0.09)" },
  low: { label: "Low", color: "#8a8a8a", bg: "rgba(255,255,255,0.05)" },
};

export function formatStars(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k`;
  return String(n);
}

export function blobUrl(htmlUrl: string, branch: string, file: string, line?: number) {
  return `${htmlUrl}/blob/${branch}/${file}${line ? `#L${line}` : ""}`;
}

/** Zero-padded index for HUD labels: 1 → "01". */
export function pad2(n: number) {
  return String(n).padStart(2, "0");
}
