/**
 * Traffic moving on the real road network.
 *
 * The map showed where the roads are and how congested they measured, but it
 * was static — which is a strange thing for a traffic product. This puts
 * vehicles on those roads, and the measurements drive them:
 *
 *   - how fast a vehicle moves  <- that corridor's avg_speed_kph
 *   - how many vehicles there are <- that corridor's avg_congestion_pct
 *   - what colour they are        <- the same congestion figure
 *
 * So Koramangala at 94% congestion and 36.1 kph is visibly denser and slower
 * than Electronic City at 54% and 43.7 kph. The difference you see is the
 * difference in the data.
 *
 * Drawn as a single THREE.Points cloud: several thousand vehicles as
 * individual meshes would be unaffordable, but as one buffer it is one draw
 * call and a typed-array update per frame.
 */
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import {
  CORRIDORS,
  congestionAt,
  congestionColour,
  measurementConfidence,
  project,
  type AreaStats,
  type RoadNetwork,
} from "./city-data";

/**
 * How many vehicles to put on the network.
 *
 * Every vehicle costs a matrix composition per frame, so a phone gets a
 * smaller fleet. At the zoom a phone shows a corridor at, the difference is
 * barely visible, and the alternative is a scene that stutters.
 */
const FLEET_DESKTOP = 2600;
const FLEET_MOBILE = 900;

function targetFleet(): number {
  if (typeof window === "undefined") return FLEET_DESKTOP;
  // Coarse pointer and a narrow screen: a phone, not a small desktop window.
  const phone =
    window.matchMedia("(max-width: 767px)").matches ||
    window.matchMedia("(pointer: coarse) and (max-width: 1024px)").matches;
  return phone ? FLEET_MOBILE : FLEET_DESKTOP;
}

/** Roads inside this radius of a corridor centre take its measurements. */
const CORRIDOR_REACH = 14;

/**
 * Scene scale, measured from the projection: 9.89 units per km, so one unit is
 * about 101 metres. 40 kph is therefore 0.11 units per second in real time.
 */
const UNITS_PER_KM = 9.89;

/**
 * Real time would be unwatchable — a vehicle would take 40 minutes to cross
 * the city — so the clock runs faster. Kept low enough that the traffic still
 * creeps rather than races, which is the honest impression for a city
 * averaging under 40 kph on its arterials.
 */
const TIME_COMPRESSION = 6;

/**
 * Measured speeds only span 36-44 kph, a 20% spread that is invisible as
 * motion. Cubing the ratio against the mean widens it to roughly 2x while
 * preserving the ordering, so slow corridors look slow. A legibility
 * exaggeration, not a measurement — the figures printed on the page are real.
 */
const SPREAD_EXPONENT = 3;

type Polyline = {
  /** Flat x,z pairs in scene space. */
  pts: Float32Array;
  /** Cumulative length at each point; last entry is the total. */
  cum: Float32Array;
  length: number;
  /** Measurements that apply to this road, if it falls inside a corridor. */
  speed: number;
  colour: THREE.Color;
  /** Relative share of the fleet, normalised across the network below. */
  weight: number;
};

export function TrafficFlow({
  network,
  areas,
  reducedMotion,
}: {
  network: RoadNetwork;
  areas: AreaStats[];
  reducedMotion: boolean;
}) {
  /** Roads, measured where we have measurements and quiet where we do not. */
  const roads = useMemo<Polyline[]>(() => {
    const stats = new Map(areas.map((a) => [a.slug, a]));
    const centres = CORRIDORS.map((c) => {
      const [x, z] = project(c.lat, c.lon);
      const stat = stats.get(c.slug);
      return stat ? { x, z, stat } : null;
    }).filter((c): c is { x: number; z: number; stat: AreaStats } => c !== null);

    // Mean measured speed, so the spread can be widened around it.
    const meanKph = centres.length
      ? centres.reduce((sum, c) => sum + c.stat.avg_speed_kph, 0) / centres.length
      : 40;

    /** kph -> scene units per second, with the spread widened for legibility. */
    const toSceneSpeed = (kph: number) => {
      const real = (kph * UNITS_PER_KM) / 3600;
      return real * TIME_COMPRESSION * Math.pow(kph / meanKph, SPREAD_EXPONENT);
    };

    const out: Polyline[] = [];
    const quiet = new THREE.Color("#2f6b52");

    for (const way of network.ways) {
      const count = way.c.length / 2;
      if (count < 2) continue;

      const pts = new Float32Array(count * 2);
      for (let i = 0; i < count; i += 1) {
        const [x, z] = project(way.c[i * 2]!, way.c[i * 2 + 1]!);
        pts[i * 2] = x;
        pts[i * 2 + 1] = z;
      }

      const cum = new Float32Array(count);
      let total = 0;
      for (let i = 1; i < count; i += 1) {
        total += Math.hypot(
          pts[i * 2]! - pts[(i - 1) * 2]!,
          pts[i * 2 + 1]! - pts[(i - 1) * 2 + 1]!,
        );
        cum[i] = total;
      }
      if (total < 1) continue;

      // Which corridor, if any, this road belongs to — measured at its midpoint.
      const mid = Math.floor(count / 2);
      const mx = pts[mid * 2]!;
      const mz = pts[mid * 2 + 1]!;
      let owner: (typeof centres)[number] | null = null;
      let nearest = CORRIDOR_REACH;
      for (const c of centres) {
        const d = Math.hypot(c.x - mx, c.z - mz);
        if (d < nearest) {
          nearest = d;
          owner = c;
        }
      }

      // Interpolated congestion, so every road carries traffic rather than
      // only the eight corridor centres. Nearby corridors dominate.
      const idwCentres = centres.map((c) => ({ x: c.x, z: c.z, pct: c.stat.avg_congestion_pct }));
      const pct = congestionAt(mx, mz, idwCentres);
      const confidence = measurementConfidence(mx, mz, idwCentres);

      if (owner || (pct !== null && confidence > 0.12)) {
        // On a corridor, use its own speed; between them, scale off the mean.
        const kph = owner ? owner.stat.avg_speed_kph : meanKph;
        out.push({
          pts,
          cum,
          length: total,
          speed: toSceneSpeed(kph),
          colour: new THREE.Color(congestionColour(pct ?? 0)).lerp(quiet, 1 - confidence),
          // Busier where the measurement says busier, thinner further out.
          weight: (0.45 + ((pct ?? 0) / 100) * 3.5) * (0.3 + confidence * 0.7),
        });
      } else {
        // Beyond any measurement: a trickle, so the city is alive but visibly
        // unmeasured.
        out.push({
          pts,
          cum,
          length: total,
          speed: toSceneSpeed(meanKph),
          colour: quiet,
          weight: way.r >= 2 ? 0.3 : 0.12,
        });
      }
    }
    return out;
  }, [network, areas]);

  /** One vehicle per slot: which road it is on, how far along, how fast. */
  const fleet = useMemo(() => {
    const target = targetFleet();
    let seed = 7321;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };

    const road: number[] = [];
    const dist: number[] = [];
    const speed: number[] = [];
    const seg: number[] = [];
    const colours: number[] = [];

    /*
     * Allocate by share of the total weighted length.
     *
     * An absolute "vehicles per unit" figure is wrong the moment the
     * projection scale changes: the first version asked for 192 vehicles
     * instead of several thousand, because the whole city is only ~260 units
     * across. Normalising against the network makes the fleet land on target
     * whatever the scale.
     */
    const totalWeighted = roads.reduce((sum, line) => sum + line.length * line.weight, 0) || 1;

    for (let r = 0; r < roads.length && road.length < target; r += 1) {
      const line = roads[r]!;
      const share = (line.length * line.weight) / totalWeighted;
      const want = Math.min(Math.round(share * target), target - road.length);
      for (let i = 0; i < want; i += 1) {
        road.push(r);
        dist.push(rand() * line.length);
        // A little spread, so a lane does not move as one rigid block.
        speed.push(line.speed * (0.82 + rand() * 0.36));
        seg.push(0);
        colours.push(line.colour.r, line.colour.g, line.colour.b);
      }
    }

    return {
      road: Int32Array.from(road),
      dist: Float32Array.from(dist),
      speed: Float32Array.from(speed),
      seg: Int32Array.from(seg),
      colours: Float32Array.from(colours),
      count: road.length,
    };
  }, [roads]);

  const mesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  // Per-instance colour, uploaded once.
  useLayoutEffect(() => {
    const node = mesh.current;
    if (!node) return;
    const colour = new THREE.Color();
    for (let i = 0; i < fleet.count; i += 1) {
      colour.setRGB(fleet.colours[i * 3]!, fleet.colours[i * 3 + 1]!, fleet.colours[i * 3 + 2]!);
      node.setColorAt(i, colour);
    }
    if (node.instanceColor) node.instanceColor.needsUpdate = true;
  }, [fleet]);

  /** Advances every vehicle and writes its transform. */
  const place = useMemo(() => {
    return (step: number) => {
      const node = mesh.current;
      if (!node) return;

      for (let i = 0; i < fleet.count; i += 1) {
        const line = roads[fleet.road[i]!];
        if (!line) continue;

        if (step > 0) {
          let d = fleet.dist[i]! + fleet.speed[i]! * step;
          if (d >= line.length) {
            d -= line.length;
            fleet.seg[i] = 0;
          }
          fleet.dist[i] = d;
        }

        const d = fleet.dist[i]!;
        // Walk from the cached segment: vehicles move a little each frame, so
        // this is O(1) in practice rather than a search from the start.
        let sIdx = fleet.seg[i]!;
        const last = line.cum.length - 1;
        while (sIdx < last - 1 && line.cum[sIdx + 1]! < d) sIdx += 1;
        while (sIdx > 0 && line.cum[sIdx]! > d) sIdx -= 1;
        fleet.seg[i] = sIdx;

        const d0 = line.cum[sIdx]!;
        const d1 = line.cum[sIdx + 1] ?? line.length;
        const t = d1 > d0 ? (d - d0) / (d1 - d0) : 0;
        const x0 = line.pts[sIdx * 2]!;
        const z0 = line.pts[sIdx * 2 + 1]!;
        const x1 = line.pts[(sIdx + 1) * 2] ?? x0;
        const z1 = line.pts[(sIdx + 1) * 2 + 1] ?? z0;

        const dx = x1 - x0;
        const dz = z1 - z0;

        dummy.position.set(x0 + dx * t, 0.9, z0 + dz * t);
        // Point along the road, so it reads as a vehicle rather than a dot.
        dummy.rotation.set(0, Math.atan2(dx, dz), 0);
        dummy.updateMatrix();
        node.setMatrixAt(i, dummy.matrix);
      }
      node.instanceMatrix.needsUpdate = true;
    };
  }, [fleet, roads, dummy]);

  useLayoutEffect(() => place(0), [place]);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    place(Math.min(delta, 1 / 20));
  });

  if (!fleet.count) return null;

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, fleet.count]} frustumCulled={false}>
      {/* Longer than wide, so the shape itself reads as a vehicle. */}
      <boxGeometry args={[0.55, 0.3, 1.5]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}
