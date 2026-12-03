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
  congestionColour,
  project,
  type AreaStats,
  type RoadNetwork,
} from "./city-data";

/** How many vehicles to put on the network. */
const TARGET_VEHICLES = 4000;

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
  const points = useRef<THREE.Points>(null);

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
    const quiet = new THREE.Color("#2e6f8a");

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

      if (owner) {
        const { avg_speed_kph: kph, avg_congestion_pct: pct } = owner.stat;
        out.push({
          pts,
          cum,
          length: total,
          // Slower where the measurement says slower.
          speed: toSceneSpeed(kph),
          colour: new THREE.Color(congestionColour(pct)),
          // Denser where the measurement says busier.
          weight: 1 + (pct / 100) * 4,
        });
      } else {
        // Off-corridor roads still carry a trickle, so the city is alive but
        // visibly unmeasured.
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

    for (let r = 0; r < roads.length && road.length < TARGET_VEHICLES; r += 1) {
      const line = roads[r]!;
      const share = (line.length * line.weight) / totalWeighted;
      const want = Math.min(Math.round(share * TARGET_VEHICLES), TARGET_VEHICLES - road.length);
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

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(fleet.count * 3), 3));
    geo.setAttribute("color", new THREE.BufferAttribute(fleet.colours, 3));
    return geo;
  }, [fleet]);

  useLayoutEffect(() => () => geometry.dispose(), [geometry]);

  /** Writes every vehicle's current position into the geometry. */
  const place = useMemo(() => {
    return (step: number) => {
      const attr = geometry.getAttribute("position") as THREE.BufferAttribute;
      const array = attr.array as Float32Array;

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
        // Walk forward from the cached segment rather than searching from the
        // start: vehicles move a little each frame, so this is O(1) in practice.
        let s = fleet.seg[i]!;
        const last = line.cum.length - 1;
        while (s < last - 1 && line.cum[s + 1]! < d) s += 1;
        while (s > 0 && line.cum[s]! > d) s -= 1;
        fleet.seg[i] = s;

        const d0 = line.cum[s]!;
        const d1 = line.cum[s + 1] ?? line.length;
        const t = d1 > d0 ? (d - d0) / (d1 - d0) : 0;
        const x0 = line.pts[s * 2]!;
        const z0 = line.pts[s * 2 + 1]!;
        const x1 = line.pts[(s + 1) * 2] ?? x0;
        const z1 = line.pts[(s + 1) * 2 + 1] ?? z0;

        array[i * 3] = x0 + (x1 - x0) * t;
        array[i * 3 + 1] = 1.1;
        array[i * 3 + 2] = z0 + (z1 - z0) * t;
      }
      attr.needsUpdate = true;
    };
  }, [geometry, fleet, roads]);

  useLayoutEffect(() => place(0), [place]);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    // Clamp, so a backgrounded tab does not teleport the whole fleet.
    place(Math.min(delta, 1 / 20));
  });

  if (!fleet.count) return null;

  return (
    <points ref={points} geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        size={1.5}
        sizeAttenuation
        vertexColors
        transparent
        opacity={0.95}
        toneMapped={false}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}
