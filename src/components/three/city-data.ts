/**
 * The real city: corridors, projection, and the road network loader.
 *
 * Everything here describes Bengaluru as it actually is, rather than a city
 * invented to look good. Road geometry is OpenStreetMap, baked to
 * `public/data/bengaluru-roads.json`; the corridor figures come live from the
 * CityFlow API at runtime.
 *
 * Pure module — no three.js, safe during SSR.
 */

/** Centre of the projection, roughly the middle of the OSM extract. */
const ORIGIN_LAT = 12.94;
const ORIGIN_LON = 77.65;

/**
 * Scene units per degree of latitude. The extract spans ~0.24° (26km), so this
 * puts the whole city inside roughly ±130 units.
 */
const UNITS_PER_DEGREE = 1100;

/** Project WGS84 to scene XZ. North is -Z, east is +X. */
export function project(lat: number, lon: number): [number, number] {
  const latScale = Math.cos((ORIGIN_LAT * Math.PI) / 180);
  return [(lon - ORIGIN_LON) * latScale * UNITS_PER_DEGREE, -(lat - ORIGIN_LAT) * UNITS_PER_DEGREE];
}

/**
 * The corridors the model covers.
 *
 * Every entry has a matching slug in the API, so every panel on the page can
 * show measured figures. Silk Board is deliberately not separate: it is
 * measured as part of Electronic City.
 *
 * Slugs match the API exactly, so live figures join onto these by key. The
 * coordinates are the real locations — they are not in the API response, which
 * returns statistics only.
 */
export type Corridor = {
  slug: string;
  name: string;
  lat: number;
  lon: number;
  /** One line on why this corridor matters, for the copy. */
  note: string;
};

export const CORRIDORS: Corridor[] = [
  {
    slug: "koramangala",
    name: "Koramangala",
    lat: 12.9352,
    lon: 77.6245,
    note: "The startup belt. Sarjapur Road and Sony World Junction carry the city's densest weekday load.",
  },
  {
    slug: "mg-road",
    name: "M.G. Road",
    lat: 12.975,
    lon: 77.606,
    note: "The commercial spine. Anil Kumble Circle and Trinity Circle peak in the evening, when everyone arrives at once.",
  },
  {
    slug: "indiranagar",
    name: "Indiranagar",
    lat: 12.9719,
    lon: 77.6412,
    note: "100 Feet Road and CMH Road. Weekend evenings behave nothing like weekday mornings.",
  },
  {
    slug: "whitefield",
    name: "Whitefield",
    lat: 12.9698,
    lon: 77.75,
    note: "The IT corridor. ITPL Main Road and Marathahalli Bridge carry the longest commute in the city.",
  },
  {
    slug: "hebbal",
    name: "Hebbal",
    lat: 13.0358,
    lon: 77.597,
    note: "Ballari Road and the Hebbal flyover: everything heading to the airport funnels through here.",
  },
  {
    slug: "yeshwanthpur",
    name: "Yeshwanthpur",
    lat: 13.0285,
    lon: 77.554,
    note: "Tumkur Road and Yeshwanthpur Circle, the north-western freight route out of the city.",
  },
  {
    slug: "jayanagar",
    name: "Jayanagar",
    lat: 12.925,
    lon: 77.5938,
    note: "South End Circle and 4th Block. An older grid absorbing modern volumes.",
  },
  {
    slug: "electronic-city",
    name: "Electronic City",
    lat: 12.8452,
    lon: 77.6602,
    note: "Hosur Road south, through Silk Board \u2014 the junction that made Bengaluru traffic a national joke. An elevated expressway solved one bottleneck and moved the rest downstream.",
  },
];

/* ------------------------------------------------------------------ *
 * Live figures from the CityFlow API
 * ------------------------------------------------------------------ */

export type AreaStats = {
  slug: string;
  name: string;
  roads: string;
  records: number;
  avg_speed_kph: number;
  avg_congestion_pct: number;
  busiest_road: string;
  first_date: string;
  last_date: string;
};

export type ForecastPoint = {
  target_date: string;
  horizon_days: number;
  congestion_pct: { predicted: number; actual: number | null };
  avg_speed_kph: { predicted: number; actual: number | null };
};

export type AreaForecast = {
  slug: string;
  area: string;
  model: string;
  as_of_date: string;
  backtest_mae_congestion: number;
  points: ForecastPoint[];
};

/** Where the API lives. Same origin in production, via the /api rewrite. */
const API_BASE = "/api";

export async function fetchAreas(signal?: AbortSignal): Promise<AreaStats[]> {
  const response = await fetch(`${API_BASE}/areas`, signal ? { signal } : {});
  if (!response.ok) throw new Error(`areas: ${response.status}`);
  const body: unknown = await response.json();
  return Array.isArray(body) ? (body as AreaStats[]) : [];
}

export async function fetchForecast(
  slug: string,
  signal?: AbortSignal,
): Promise<AreaForecast | null> {
  const response = await fetch(`${API_BASE}/areas/${slug}/forecast`, signal ? { signal } : {});
  if (!response.ok) return null;
  return (await response.json()) as AreaForecast;
}

/* ------------------------------------------------------------------ *
 * Road network
 * ------------------------------------------------------------------ */

export type RoadWay = {
  /** Flat [lat, lon, lat, lon, ...]. */
  c: number[];
  /** Road class: 3 motorway, 2 trunk, 1 primary. */
  r: number;
  n?: string;
};

export type RoadNetwork = {
  source: string;
  bbox: [number, number, number, number];
  ways: RoadWay[];
};

export async function fetchRoads(signal?: AbortSignal): Promise<RoadNetwork> {
  const response = await fetch("/data/bengaluru-roads.json", signal ? { signal } : {});
  if (!response.ok) throw new Error(`roads: ${response.status}`);
  return (await response.json()) as RoadNetwork;
}

/**
 * Congestion 0-100 to a colour, as a hex string.
 *
 * One hue throughout: severity is carried by lightness, pale sea green for
 * free-flowing down to deep sea green for jammed. An amber-and-red ramp reads
 * faster, but the brief is a single colour combination, and a monochrome ramp
 * still orders correctly — it is how choropleth maps have always worked.
 */
export function congestionColour(pct: number): string {
  const t = Math.max(0, Math.min(100, pct)) / 100;
  // free (green) -> slow (amber) -> jammed (red)
  const stops: [number, [number, number, number]][] = [
    [0.0, [0x8f, 0xd9, 0xb6]],
    [0.55, [0x3c, 0xb3, 0x71]],
    [1.0, [0x14, 0x50, 0x3a]],
  ];
  let lo = stops[0]!;
  let hi = stops[stops.length - 1]!;
  for (let i = 0; i < stops.length - 1; i += 1) {
    if (t >= stops[i]![0] && t <= stops[i + 1]![0]) {
      lo = stops[i]!;
      hi = stops[i + 1]!;
      break;
    }
  }
  const span = hi[0] - lo[0] || 1;
  const k = (t - lo[0]) / span;
  const channel = (i: number) => Math.round(lo[1][i]! + (hi[1][i]! - lo[1][i]!) * k);
  return `#${[0, 1, 2].map((i) => channel(i).toString(16).padStart(2, "0")).join("")}`;
}
