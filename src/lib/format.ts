const NUMBER_FORMAT = new Intl.NumberFormat("en-US");
const COMPACT_FORMAT = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return NUMBER_FORMAT.format(Math.round(value));
}

export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return "0";
  if (Math.abs(value) < 1000) return NUMBER_FORMAT.format(Math.round(value));
  return COMPACT_FORMAT.format(Math.round(value)).toLowerCase();
}

export function formatPercent(ratio: number, digits = 0): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return "0%";
  const percent = ratio * 100;
  if (digits > 0) return `${percent.toFixed(digits)}%`;
  return `${Math.round(percent)}%`;
}

export function formatVisitDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0 minutes";
  const minutes = seconds / 60;
  if (minutes < 1) return `${Math.max(1, Math.round(seconds))} seconds`;
  if (minutes < 10) {
    return `${(Math.round(minutes * 10) / 10).toFixed(1)} minutes`;
  }
  return `${Math.round(minutes)} minutes`;
}

export function pluralize(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return `${formatNumber(count)} ${count === 1 ? singular : plural}`;
}
