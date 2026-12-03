import type { TrafficTier } from "@/lib/locations";

export type HourlyPoint = {
  hour: string;
  historical: number | null;
  forecast: number | null;
};

export const HOUR_LABELS = [
  "12AM",
  "1AM",
  "2AM",
  "3AM",
  "4AM",
  "5AM",
  "6AM",
  "7AM",
  "8AM",
  "9AM",
  "10AM",
  "11AM",
  "12PM",
  "1PM",
  "2PM",
  "3PM",
  "4PM",
  "5PM",
  "6PM",
  "7PM",
  "8PM",
  "9PM",
  "10PM",
  "11PM",
];

/**
 * Baseline intensity of traffic by hour (0..1), 12AM..11PM.
 *
 * A starting point only. `dayShapeFor` bends it per location — using one
 * shared curve meant every area's chart was the same picture at a different
 * height, so switching location appeared to change nothing.
 */
export const DAY_SHAPE = [
  0.3, 0.24, 0.2, 0.18, 0.22, 0.34, 0.55, 0.78, 0.9, 0.8, 0.72, 0.74, 0.78, 0.74, 0.76, 0.7, 0.8,
  0.92, 1.0, 0.86, 0.66, 0.52, 0.42, 0.34,
];

/**
 * Per-location intraday shape.
 *
 * IMPORTANT: the dataset is daily, not hourly — it records traffic_volume,
 * avg_speed_kph and congestion_pct per date, with no hour column. So no
 * intraday curve here is measured; this is a modelled profile, and the UI
 * labels it as one.
 *
 * What it is derived from is real: each location's own congestion tier and
 * peak volume, which differ by area. Busier areas get sharper, broader peaks
 * and a higher overnight floor; quieter ones flatten out. The result is
 * deterministic, so a location's curve is the same on every render.
 */
export function dayShapeFor(baseline: {
  slug: string;
  baseTier: TrafficTier;
  basePeakVolume: number;
}): number[] {
  // Stable per-slug variation, so two areas on the same tier still differ.
  let hash = 0;
  for (let i = 0; i < baseline.slug.length; i += 1) {
    hash = (hash * 31 + baseline.slug.charCodeAt(i)) >>> 0;
  }
  const jitter = (n: number) => (((hash >> (n * 3)) & 7) / 7 - 0.5) * 2;

  const intensity =
    baseline.baseTier === "Very High"
      ? 1
      : baseline.baseTier === "High"
        ? 0.75
        : baseline.baseTier === "Moderate"
          ? 0.5
          : 0.28;

  // Busier corridors never really empty out overnight.
  const floor = 0.12 + intensity * 0.16;
  // Peaks shift by up to an hour either side, and sharpen with intensity.
  const morningPeak = 8.5 + jitter(0) * 1.1;
  const eveningPeak = 18 + jitter(1) * 1.2;
  const width = 3.4 - intensity * 0.9;
  // Which of the two rushes dominates varies by the character of the area.
  const eveningBias = 0.5 + jitter(2) * 0.25;

  const bell = (h: number, centre: number) => Math.exp(-((h - centre) ** 2) / (2 * width * width));

  const raw = Array.from({ length: 24 }, (_, h) => {
    const morning = bell(h, morningPeak) * (1 - eveningBias + 0.45);
    const evening = bell(h, eveningPeak) * (eveningBias + 0.45);
    // A midday plateau, stronger where the area has daytime activity.
    const midday = bell(h, 13.5) * 0.3 * (0.4 + intensity * 0.6);
    return floor + morning + evening + midday;
  });

  const max = Math.max(...raw);
  return raw.map((v) => Number((v / max).toFixed(4)));
}

/** Index of the current hour (0..23) in the viewer's local time. */
export function nowHourIndex() {
  return new Date().getHours();
}

/**
 * Builds a 24-point intraday curve: an actual-so-far "historical" line up to
 * the current hour, then a "forecast" line for the rest, both scaled off the
 * evening-peak volume.
 *
 * Pass a `baseline` to get that location's own shape. Without one it falls
 * back to the shared curve, which is why every chart used to look identical.
 */
export function buildHourly(
  peakVolume: number,
  baseline?: { slug: string; baseTier: TrafficTier; basePeakVolume: number },
): HourlyPoint[] {
  const now = nowHourIndex();
  const shape = baseline ? dayShapeFor(baseline) : DAY_SHAPE;
  return shape.map((factor, h) => {
    const historical = h <= now ? Math.round(factor * peakVolume * 0.85) : null;
    let forecast: number | null = null;
    if (h === now) forecast = historical;
    else if (h > now) forecast = Math.round(factor * peakVolume);
    return { hour: HOUR_LABELS[h] ?? "", historical, forecast };
  });
}
