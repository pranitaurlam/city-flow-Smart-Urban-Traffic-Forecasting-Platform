/**
 * The twelve stops on the Bengaluru tour, and where they sit in the scene.
 *
 * Placement is a deliberate cartographic compromise, the same one a transit
 * map makes. A straight lat/lon projection is useless here: Vidhana Soudha,
 * Cubbon Park, UB City, Church Street and MG Road are all within about a
 * kilometre of each other, so at any scale that fits Whitefield on screen they
 * collapse into one unreadable blob — which is exactly what made the first
 * version feel congested.
 *
 * So we keep each landmark's true *bearing* from the city centre — Bangalore
 * Palace really is due north, Whitefield really is far east — and compress its
 * *distance* with a square root. That pulls the far suburbs in and pushes the
 * crowded core apart. A short relaxation pass then guarantees no two stops end
 * up closer than their footprints allow.
 *
 * Pure module: no three.js, safe to import during SSR.
 */

/** City centre, near Cubbon Park. */
const ORIGIN_LAT = 12.9716;
const ORIGIN_LON = 77.5946;

/** Kilometres per degree of latitude, near enough at this scale. */
const KM_PER_DEG_LAT = 110.57;

/**
 * The ring the stops are laid out on. Every landmark keeps its true bearing;
 * its distance is remapped into this band, nearest stop at RING_MIN and
 * furthest at RING_MAX.
 *
 * A plain scale factor put Whitefield (15km, four times further out than
 * anything else) 62 units away while the core sat at 10-20, so the route had
 * to run out east and hairpin straight back — the road doubled over itself.
 * Compressing into a band keeps the loop evenly paced and still rides out to
 * Whitefield last-but-one, furthest from the centre.
 */
/** The ride ends here. See the rotation in `build`. */
const FINISH_ID = "cubbon-park";

const RING_MIN = 50;
const RING_MAX = 115;

/**
 * No two landmarks may sit closer than this, in scene units.
 *
 * Sized against the ring: twelve stops on a ~500-unit loop land roughly 40
 * apart, which leaves room for a stretch of road, buildings and street lights
 * between each one. An earlier, tighter ring put stops ~20 units apart and
 * there was no room for anything between them.
 */
const MIN_SEPARATION = 34;

export type LandmarkKind =
  | "soudha"
  | "palace"
  | "park"
  | "highstreet"
  | "district"
  | "temple"
  | "mall"
  | "techpark"
  /** Cubbon Park only: the crowd scene that closes the ride. */
  | "citypark";

export type Landmark = {
  id: string;
  name: string;
  kicker: string;
  blurb: string;
  lat: number;
  lon: number;
  kind: LandmarkKind;
  /** Scene coordinates, derived below. North is -Z, east is +X. */
  x: number;
  z: number;
  /** True distance from the city centre, km — shown in the copy. */
  distanceKm: number;
  /** How the camera frames this stop. */
  camHeight: number;
  camDistance: number;
};

type LandmarkSeed = Omit<Landmark, "x" | "z" | "distanceKm">;

/**
 * The twelve stops. Declaration order is not visit order — `build` sorts them
 * by bearing so the route forms a simple loop (see the note there).
 */
const SEEDS: LandmarkSeed[] = [
  {
    id: "iskcon",
    name: "ISKCON Temple",
    kicker: "Rajajinagar · Northwest",
    blurb:
      "A hilltop temple complex on Hare Krishna Hill. Festival days here turn the surrounding arterial roads over to pedestrians and parking, and the knock-on reaches well past Rajajinagar.",
    lat: 12.9854,
    lon: 77.5509,
    kind: "temple",
    camHeight: 13,
    camDistance: 26,
  },
  {
    id: "bangalore-palace",
    name: "Bangalore Palace",
    kicker: "Tudor revival, 1878 · North",
    blurb:
      "Wood, turrets and fortified towers on forty acres. Concert and exhibition days spike every road around it — the kind of event-driven surge a plain historical average misses entirely.",
    lat: 12.9988,
    lon: 77.5921,
    kind: "palace",
    camHeight: 12,
    camDistance: 24,
  },
  {
    id: "vidhana-soudha",
    name: "Vidhana Soudha",
    kicker: "Seat of the state · Centre",
    blurb:
      "Karnataka's legislature, and the anchor of the civic core. The roads around it carry some of the city's most predictable weekday peaks — which makes them among the easiest to forecast.",
    lat: 12.9794,
    lon: 77.5912,
    kind: "soudha",
    camHeight: 11,
    camDistance: 23,
  },
  {
    id: "cubbon-park",
    name: "Cubbon Park",
    kicker: "300 acres of green · Centre",
    blurb:
      "The lung at the middle of the city. Its gates close to traffic on Sundays and holidays, and the surrounding network feels every bit of it — proof that road capacity is a schedule, not a constant.",
    lat: 12.9763,
    lon: 77.5929,
    kind: "citypark",
    camHeight: 11,
    camDistance: 24,
  },
  {
    id: "ub-city",
    name: "UB City",
    kicker: "Vittal Mallya Road · Centre",
    blurb:
      "The city's luxury retail tower, and one of its sharpest evening bottlenecks. Demand here is driven by opening hours rather than commuting, so its peak sits late and holds.",
    lat: 12.9719,
    lon: 77.5963,
    kind: "mall",
    camHeight: 12,
    camDistance: 22,
  },
  {
    id: "church-street",
    name: "Church Street",
    kicker: "Nightlife · Centre",
    blurb:
      "Cobbled, pedestrian-first and packed after sunset. A short hop off MG Road, and a case study in how one closed stretch redistributes traffic onto everything around it.",
    lat: 12.9754,
    lon: 77.6033,
    kind: "highstreet",
    camHeight: 9,
    camDistance: 20,
  },
  {
    id: "mg-road",
    name: "MG Road",
    kicker: "After dark · Centre east",
    blurb:
      "The best-known commercial spine in Bengaluru. Evening congestion here is less about commuters than about everyone arriving at once — exactly the pattern a weather-and-calendar model picks up.",
    lat: 12.975,
    lon: 77.606,
    kind: "highstreet",
    camHeight: 9,
    camDistance: 21,
  },
  {
    id: "indiranagar",
    name: "Indiranagar",
    kicker: "100 Feet Road · East",
    blurb:
      "Restaurants, bars and a permanently contested 100 Feet Road. Weekend evenings here behave nothing like weekday mornings, which is why a single daily average tells you almost nothing.",
    lat: 12.9719,
    lon: 77.6412,
    kind: "district",
    camHeight: 13,
    camDistance: 26,
  },
  {
    id: "whitefield",
    name: "Whitefield",
    kicker: "ITPL · Far east",
    blurb:
      "The IT corridor, fifteen kilometres out. The longest, most punishing commute in the city, and the one where knowing your departure time a day ahead is worth the most.",
    lat: 12.9856,
    lon: 77.7367,
    kind: "techpark",
    camHeight: 16,
    camDistance: 30,
  },
  {
    id: "koramangala",
    name: "Koramangala",
    kicker: "Where the city works · Southeast",
    blurb:
      "Bengaluru's startup belt. Dense, young and permanently under pressure — the neighbourhood that made this city a byword for traffic in the first place.",
    lat: 12.9352,
    lon: 77.6245,
    kind: "district",
    camHeight: 14,
    camDistance: 27,
  },
  {
    id: "lalbagh",
    name: "Lalbagh",
    kicker: "Botanical garden, 1760 · South",
    blurb:
      "Two hundred and forty acres, a glass house, and a rock older than almost anything else in the city. Flower show weeks reshape traffic across the whole southern core.",
    lat: 12.9507,
    lon: 77.5848,
    kind: "park",
    camHeight: 12,
    camDistance: 25,
  },
  {
    id: "bull-temple",
    name: "Bull Temple",
    kicker: "Basavanagudi · Southwest",
    blurb:
      "Kempegowda's sixteenth-century Nandi temple, in the old quarter. Narrow approach roads and a festival calendar that the surrounding grid was never built to absorb.",
    lat: 12.9426,
    lon: 77.565,
    kind: "temple",
    camHeight: 11,
    camDistance: 23,
  },
];

/** True bearing and true distance from the city centre. */
function polar(lat: number, lon: number) {
  const latScale = Math.cos((ORIGIN_LAT * Math.PI) / 180);
  const east = (lon - ORIGIN_LON) * KM_PER_DEG_LAT * latScale;
  const north = (lat - ORIGIN_LAT) * KM_PER_DEG_LAT;
  return {
    distanceKm: Math.hypot(east, north),
    bearing: Math.atan2(east, north),
  };
}

/**
 * Push any overlapping pair apart until everything clears MIN_SEPARATION.
 * Runs on a dozen points, so a few fixed iterations are plenty.
 */
function relax(points: { x: number; z: number }[]) {
  for (let pass = 0; pass < 60; pass += 1) {
    let moved = false;
    for (let i = 0; i < points.length; i += 1) {
      for (let j = i + 1; j < points.length; j += 1) {
        const a = points[i];
        const b = points[j];
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d >= MIN_SEPARATION || d === 0) continue;
        const push = (MIN_SEPARATION - d) / 2;
        const ux = dx / d;
        const uz = dz / d;
        a.x -= ux * push;
        a.z -= uz * push;
        b.x += ux * push;
        b.z += uz * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
}

function build(): Landmark[] {
  const polars = SEEDS.map((seed) => ({ seed, ...polar(seed.lat, seed.lon) }));
  const maxKm = Math.max(...polars.map((p) => p.distanceKm));

  // Bearing kept exactly; distance remapped into the ring band. sqrt keeps the
  // near-centre stops from all landing on RING_MIN together.
  const projected = polars.map(({ seed, distanceKm, bearing }) => {
    const r = RING_MIN + (RING_MAX - RING_MIN) * Math.sqrt(distanceKm / maxKm);
    return {
      seed,
      distanceKm,
      x: Math.sin(bearing) * r,
      z: -Math.cos(bearing) * r,
    };
  });

  relax(projected);

  /*
   * Visit order: clockwise from north, by true bearing.
   *
   * A hand-written order read better as a narrative, but it produced a route
   * that crossed itself near the centre — and because each landmark sits on a
   * platform beside the road, a crossing meant the rider drove straight
   * through another stop's buildings.
   *
   * Points ordered by bearing around a common centre always form a simple
   * polygon, so sorting this way guarantees the road never runs through a
   * landmark belonging to a different leg.
   */
  const byBearing = [...projected].sort((a, b) => {
    const angle = (p: { x: number; z: number }) =>
      (Math.atan2(p.x, -p.z) + Math.PI * 2) % (Math.PI * 2);
    return angle(a) - angle(b);
  });

  /*
   * Rotate the loop so the ride finishes at Cubbon Park.
   *
   * The bearing sort fixes the *cycle*, not where it starts. Rotating the
   * array picks a different starting point on the same loop, which leaves the
   * geometry — and the no-self-crossing guarantee — untouched.
   */
  const finishIndex = byBearing.findIndex(({ seed }) => seed.id === FINISH_ID);
  const rotated =
    finishIndex === -1
      ? byBearing
      : [...byBearing.slice(finishIndex + 1), ...byBearing.slice(0, finishIndex + 1)];

  return rotated.map(({ seed, x, z, distanceKm }) => ({ ...seed, x, z, distanceKm }));
}

export const LANDMARKS: Landmark[] = build();

/** Furthest stop from the origin — sizes the ground plane and fog. */
export const TOUR_RADIUS = Math.max(...LANDMARKS.map((l) => Math.hypot(l.x, l.z))) + 18;
