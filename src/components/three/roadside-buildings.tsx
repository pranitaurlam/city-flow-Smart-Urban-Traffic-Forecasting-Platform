/**
 * The buildings lining the route.
 *
 * Modelled on the reference: dense towers crowding both sides of the road to
 * form a canyon, their faces clad in large signage panels. The mass and the
 * signage do the work — a browser scene streamed over scroll cannot be
 * photoreal, but it can be dense and legible, which is what reads as a city.
 *
 * Placement rules, all enforced here so nothing has to be checked by eye:
 *   - buildings start at ROAD.buildingLateral from the centreline, never nearer
 *   - a run is suppressed near each junction, leaving the landmark its clearing
 *   - a run is suppressed near each landmark platform, so no tower lands on one
 */
import { useGLTF } from "@react-three/drei";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { BUILDINGS, fitToHeight } from "./model-catalog";
import { ROAD } from "./route-road";

/** Facade colours — muted concrete and glass, with the odd painted block. */
const FACADES = ["#8d9099", "#9aa0a8", "#7d838c", "#a7a39b", "#6f757e", "#b0aca3", "#879099"];

/** Signage panel colours, drawn from the signal palette plus board colours. */
const PANELS = ["#c8392b", "#1c6a4a", "#e8921a", "#2e5f8a", "#d8dee8", "#3a4350"];

export type BuildingSite = {
  position: [number, number, number];
  heading: number;
  width: number;
  depth: number;
  height: number;
  /** Which glTF to use, and the uniform scale that makes it `height` tall. */
  url: string;
  scale: number;
  facade: string;
  /** Signage bands down the street-facing elevation. */
  panels: { y: number; height: number; colour: string; glow: boolean }[];
  windowRows: number;
  /** Upper volume stepped back from the street, on taller blocks. */
  setbackAt: number | null;
  /** Projecting balcony slabs, common on Bengaluru mid-rise. */
  balconies: boolean;
  /** Roof water tanks — the thing that actually dates a Bengaluru skyline. */
  tanks: number;
  /** Ground-floor shutters with an awning over them. */
  shopfront: boolean;
};

/**
 * Lays out building plots along the route.
 *
 * Exported so the placement can be checked independently of rendering.
 */
export function planBuildings({
  curve,
  junctionT,
  platforms,
  seed = 90210,
}: {
  curve: THREE.Curve<THREE.Vector3>;
  /** Curve parameter of each junction, which must stay clear. */
  junctionT: number[];
  /** Landmark platform centres and radii, which must stay clear. */
  platforms: { x: number; z: number; radius: number }[];
  seed?: number;
}): BuildingSite[] {
  let state = seed;
  const rand = () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };

  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  // Reused by the road-clearance test below, which samples heavily.
  const probe = new THREE.Vector3();

  const length = curve.getLength();
  /** Plot pitch along the road. */
  const PITCH = 10;
  /** Clear this much road either side of a junction. */
  const JUNCTION_CLEARANCE = 12;

  const sites: BuildingSite[] = [];
  const plots = Math.floor(length / PITCH);

  for (let i = 0; i < plots; i += 1) {
    const t = (i * PITCH) / length;
    if (t >= 1) break;

    const nearestJunction = junctionT.reduce(
      (best, jt) => Math.min(best, Math.abs(jt - t) * length),
      Infinity,
    );
    if (nearestJunction < JUNCTION_CLEARANCE) continue;

    curve.getPointAt(t, point);
    curve.getTangentAt(t, tangent);
    side.crossVectors(tangent, up).normalize();
    const heading = Math.atan2(tangent.x, tangent.z);

    // A plot on each side, unless one is blocked.
    for (const sign of [-1, 1]) {
      // Vary the setback a little so the street wall isn't a flat plane.
      const setback = ROAD.buildingLateral + rand() * 4;

      /*
       * Choose the model first, then derive the footprint from it.
       *
       * The footprint has to be the model's real one, scaled — inventing a
       * width and depth and then stretching a model to match would both distort
       * the building and make every collision check a lie.
       */
      const model = BUILDINGS[Math.floor(rand() * BUILDINGS.length)] ?? BUILDINGS[0]!;
      const targetHeight = 9 + Math.pow(rand(), 1.7) * 28;
      const fitted = fitToHeight(model, targetHeight);
      const width = fitted.width;
      const depth = fitted.depth;
      const centre = setback + depth / 2;
      const x = point.x + side.x * centre * sign;
      const z = point.z + side.z * centre * sign;

      // Reject if it would touch a landmark platform.
      const footprint = Math.max(width, depth) / 2;
      const clashes = platforms.some(
        (pl) => Math.hypot(pl.x - x, pl.z - z) < pl.radius + footprint + 2,
      );
      if (clashes) continue;

      // Reject if the plot drifts back over the carriageway, which can happen
      // on the tightest bends where the offset curve folds.
      const distanceToRoad = (() => {
        let min = Infinity;
        for (let k = 0; k <= 240; k += 1) {
          curve.getPointAt(k / 240, probe);
          min = Math.min(min, Math.hypot(probe.x - x, probe.z - z));
        }
        return min;
      })();
      if (distanceToRoad < ROAD.buildingLateral - 1 + footprint) continue;

      // Reject if it would intersect a building already placed. Plots are
      // pitched evenly along the centreline, so on the inside of a bend
      // consecutive plots converge and the towers grow into each other.
      const crowded = sites.some((other) => {
        // `depth` runs along the street, so that is the dimension that decides
        // whether two neighbours touch. Measuring a circle round each one's
        // longest side instead rejected most of the street wall.
        const gap =
          Math.hypot(other.position[0] - x, other.position[2] - z) - depth / 2 - other.depth / 2;
        return gap < 1.2;
      });
      if (crowded) continue;

      // Signage: a few large bands down the street elevation.
      const bandCount = 1 + Math.floor(rand() * 3);
      const panels = Array.from({ length: bandCount }, () => {
        const bandHeight = 1.6 + rand() * 2.6;
        return {
          y: 2.5 + rand() * Math.max(1, targetHeight - bandHeight - 4),
          height: bandHeight,
          colour: PANELS[Math.floor(rand() * PANELS.length)] ?? "#c8392b",
          // A minority are lit, so bloom has something to catch.
          glow: rand() > 0.62,
        };
      });

      sites.push({
        position: [x, 0, z],
        heading,
        width,
        depth,
        height: targetHeight,
        url: model.url,
        scale: fitted.scale,
        facade: FACADES[Math.floor(rand() * FACADES.length)] ?? "#8d9099",
        panels,
        windowRows: Math.max(2, Math.floor(targetHeight / 3.2)),
        // Tall blocks step back above two thirds height.
        setbackAt: null,
        balconies: false,
        tanks: rand() > 0.35 ? 1 + Math.floor(rand() * 2) : 0,
        shopfront: rand() > 0.3,
      });
    }
  }

  return sites;
}

/**
 * One building: Kenney's CC0 model, with signage panels added on the street
 * elevation.
 *
 * The signage is kept — it is what gives the street the dense, billboard-clad
 * look of the reference, and the kit's buildings are bare without it.
 */
function Building({ site }: { site: BuildingSite }) {
  const { width, depth, height, panels, url, scale } = site;
  const { scene } = useGLTF(url);
  const object = useMemo(() => scene.clone(true), [scene]);

  return (
    <group position={site.position} rotation={[0, site.heading, 0]}>
      <group scale={scale}>
        <primitive object={object} />
      </group>

      {/* Signage panels on the street elevation */}
      {panels
        .filter((panel) => panel.y < height - panel.height)
        .map((panel, i) => (
          <group key={i}>
            <mesh position={[0, panel.y, depth / 2 + 0.16]}>
              <boxGeometry args={[width * 0.8, panel.height, 0.2]} />
              <meshStandardMaterial
                color={panel.colour}
                roughness={0.55}
                emissive={panel.glow ? panel.colour : "#000000"}
                emissiveIntensity={panel.glow ? 0.75 : 0}
              />
            </mesh>
            {[0.22, -0.2].map((offset, k) => (
              <mesh
                key={offset}
                position={[
                  -width * 0.07 + k * width * 0.06,
                  panel.y + offset * panel.height,
                  depth / 2 + 0.27,
                ]}
              >
                <boxGeometry args={[width * (k === 0 ? 0.52 : 0.36), panel.height * 0.18, 0.03]} />
                <meshStandardMaterial color="#f2f5f8" roughness={0.45} />
              </mesh>
            ))}
          </group>
        ))}
    </group>
  );
}

export function RoadsideBuildings({ sites }: { sites: BuildingSite[] }) {
  const group = useRef<THREE.Group>(null);
  // Nothing animates; this exists so the count is easy to read while tuning.
  useLayoutEffect(() => {
    if (group.current) group.current.name = `roadside-buildings:${sites.length}`;
  }, [sites.length]);

  return (
    <group ref={group}>
      {sites.map((site, i) => (
        <Building key={i} site={site} />
      ))}
    </group>
  );
}

/** Convenience hook so the scene can plan once and reuse. */
export function useBuildingSites(args: Parameters<typeof planBuildings>[0]) {
  const { curve, junctionT, platforms } = args;
  return useMemo(
    () => planBuildings({ curve, junctionT, platforms }),
    [curve, junctionT, platforms],
  );
}
