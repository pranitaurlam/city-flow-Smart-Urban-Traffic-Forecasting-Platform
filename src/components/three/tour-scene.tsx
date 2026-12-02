/**
 * The Bengaluru ride.
 *
 * Daylight. A rider on a motorbike travels a real road from landmark to
 * landmark as you scroll, past signals that actually cycle, constables
 * directing traffic at the junctions, barricades, cones, street lights and
 * other vehicles sharing the carriageway.
 *
 * Two earlier versions are worth knowing about, because this one is shaped by
 * their failures. The first put the landmarks inside a dense procedural night
 * city and was unreadable. The second stripped that back to a glowing line on
 * a dark map, which was legible but abstract — it never felt like travelling.
 * Hence a road you can see, in daylight, with someone on it.
 *
 * Imports three.js — client-only, loaded via `city-canvas.tsx`.
 */
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { LANDMARKS, TOUR_RADIUS } from "./landmarks";
import { PRELOAD_URLS } from "./model-catalog";
import { Landmarks, type LandmarkPlacement } from "./landmark-models";
import { Rider } from "./rider";
import { RoadsideBuildings, planBuildings } from "./roadside-buildings";
import { ROAD, buildCentreDashes, buildRibbon, buildZebra, halfWidthAt } from "./route-road";
import {
  Barricade,
  Cones,
  ParkedCars,
  RoadTraffic,
  SignBoard,
  StreetLight,
  TrafficPolice,
  TrafficSignal,
} from "./street-furniture";

/** Landmark platform radius and model scale — the placement maths needs both. */
export const LANDMARK_PLATFORM = 8;
export const LANDMARK_SCALE = 1.25;

const SKY_TOP = "#5fa8dc";
const SKY_HORIZON = "#dcecf5";

/* ------------------------------------------------------------------ *
 * Sky
 * ------------------------------------------------------------------ */

/** Gradient sky dome. Cheaper than a physical sky and easier to key colours to. */
function Sky() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          top: { value: new THREE.Color(SKY_TOP) },
          horizon: { value: new THREE.Color(SKY_HORIZON) },
        },
        vertexShader: `
          varying vec3 vWorld;
          void main() {
            vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec3 vWorld;
          uniform vec3 top;
          uniform vec3 horizon;
          void main() {
            // Blend on height, easing so the horizon band stays tight.
            float h = clamp(normalize(vWorld).y, 0.0, 1.0);
            gl_FragColor = vec4(mix(horizon, top, pow(h, 0.55)), 1.0);
          }
        `,
      }),
    [],
  );
  useLayoutEffect(() => () => material.dispose(), [material]);

  return (
    <mesh material={material} scale={[1, 1, 1]}>
      <sphereGeometry args={[TOUR_RADIUS + 260, 32, 20]} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ *
 * Road
 * ------------------------------------------------------------------ */

function Road({ curve, junctionT }: { curve: THREE.Curve<THREE.Vector3>; junctionT: number[] }) {
  // ~8 samples per unit of road gives smooth bends without a huge buffer.
  const samples = 1400;

  // Everything that follows the road edge reads its offset from here, so the
  // carriageway, kerbs, verges and edge lines all widen into the highway
  // stretches together instead of drifting apart.
  const edge = useMemo(() => (t: number) => halfWidthAt(junctionT, t), [junctionT]);

  const surface = useMemo(
    () => buildRibbon(curve, samples, (t) => -edge(t), edge, ROAD.surfaceY),
    [curve, samples, edge],
  );
  const kerbLeft = useMemo(
    () =>
      buildRibbon(
        curve,
        samples,
        (t) => -edge(t) - ROAD.kerbWidth,
        (t) => -edge(t),
        ROAD.kerbY,
      ),
    [curve, samples, edge],
  );
  const kerbRight = useMemo(
    () => buildRibbon(curve, samples, edge, (t) => edge(t) + ROAD.kerbWidth, ROAD.kerbY),
    [curve, samples, edge],
  );
  const verge = useMemo(
    () =>
      buildRibbon(
        curve,
        samples,
        (t) => -edge(t) - 7,
        (t) => edge(t) + 7,
        ROAD.surfaceY - 0.05,
      ),
    [curve, samples, edge],
  );
  // Two dashed dividers, one each side of the middle lane.
  const dividerLeft = useMemo(
    () => buildCentreDashes(curve, samples, 0.14, ROAD.markingY, -ROAD.laneWidth / 2),
    [curve, samples, edge],
  );
  const dividerRight = useMemo(
    () => buildCentreDashes(curve, samples, 0.14, ROAD.markingY, ROAD.laneWidth / 2),
    [curve, samples, edge],
  );
  const edgeLeft = useMemo(
    () =>
      buildRibbon(
        curve,
        samples,
        (t) => -edge(t) + 0.25,
        (t) => -edge(t) + 0.42,
        ROAD.markingY,
      ),
    [curve, samples, edge],
  );
  const edgeRight = useMemo(
    () =>
      buildRibbon(
        curve,
        samples,
        (t) => edge(t) - 0.42,
        (t) => edge(t) - 0.25,
        ROAD.markingY,
      ),
    [curve, samples, edge],
  );

  useLayoutEffect(
    () => () => {
      for (const g of [
        surface,
        kerbLeft,
        kerbRight,
        verge,
        dividerLeft,
        dividerRight,
        edgeLeft,
        edgeRight,
      ])
        g.dispose();
    },
    [surface, kerbLeft, kerbRight, verge, dividerLeft, dividerRight, edgeLeft, edgeRight],
  );

  return (
    <group>
      {/* Grass verge either side, so the road isn't floating on bare ground */}
      <mesh geometry={verge}>
        <meshStandardMaterial color="#6f8a53" roughness={0.95} />
      </mesh>
      <mesh geometry={surface}>
        <meshStandardMaterial color="#4a4e55" roughness={0.88} metalness={0.04} />
      </mesh>
      <mesh geometry={kerbLeft}>
        <meshStandardMaterial color="#c9cdd4" roughness={0.8} />
      </mesh>
      <mesh geometry={kerbRight}>
        <meshStandardMaterial color="#c9cdd4" roughness={0.8} />
      </mesh>
      <mesh geometry={dividerLeft}>
        <meshStandardMaterial color="#f0f3f7" roughness={0.6} />
      </mesh>
      <mesh geometry={dividerRight}>
        <meshStandardMaterial color="#f0f3f7" roughness={0.6} />
      </mesh>
      <mesh geometry={edgeLeft}>
        <meshStandardMaterial color="#e9edf2" roughness={0.65} />
      </mesh>
      <mesh geometry={edgeRight}>
        <meshStandardMaterial color="#e9edf2" roughness={0.65} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Junctions: where the road meets each landmark
 * ------------------------------------------------------------------ */

/**
 * Places the roadside kit at each landmark: a signal, a constable, barricades,
 * cones and a zebra crossing on the approach. Positions come from the curve,
 * so everything lands on the correct side of the correct piece of road.
 */
function Junctions({
  curve,
  reducedMotion,
}: {
  curve: THREE.Curve<THREE.Vector3>;
  reducedMotion: boolean;
}) {
  // Each landmark sits at a known fraction along the route.
  const stops = useMemo(() => {
    const last = LANDMARKS.length - 1;
    const point = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const side = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);

    return LANDMARKS.map((landmark, i) => {
      const t = i / last;
      // Pull the junction kit slightly before the stop, so the rider passes it
      // on the way in rather than finding it behind them.
      const approach = Math.max(0, t - 0.012);
      curve.getPointAt(approach, point);
      curve.getTangentAt(approach, tangent);
      side.crossVectors(tangent, up).normalize();
      const heading = Math.atan2(tangent.x, tangent.z);

      const at = (lateral: number, along = 0) =>
        [
          point.x + side.x * lateral + tangent.x * along,
          ROAD.surfaceY,
          point.z + side.z * lateral + tangent.z * along,
        ] as [number, number, number];

      return {
        id: landmark.id,
        index: i,
        zebraT: approach,
        heading,
        signal: at(-ROAD.signalLateral),
        police: at(-ROAD.policeLateral, 3.5),
        barricade: at(ROAD.barricadeLateral, 1.5),
        sign: at(0, -14),
        cones: [
          at(-(ROAD.halfWidth - 0.6), 5.2),
          at(-(ROAD.halfWidth - 1.2), 6.4),
          at(-(ROAD.halfWidth - 1.8), 7.6),
        ],
      };
    });
  }, [curve]);

  const zebras = useMemo(
    () => stops.map((s) => buildZebra(curve, s.zebraT, ROAD.halfWidth - 0.4, ROAD.markingY)),
    [curve, stops],
  );
  useLayoutEffect(() => () => zebras.forEach((z) => z.dispose()), [zebras]);

  const cones = useMemo(() => stops.flatMap((s) => s.cones), [stops]);

  return (
    <group>
      {zebras.map((geometry, i) => (
        <mesh key={i} geometry={geometry}>
          <meshStandardMaterial color="#f2f5f8" roughness={0.6} />
        </mesh>
      ))}

      {stops.map((stop) => (
        <group key={stop.id}>
          <group position={stop.signal} rotation={[0, stop.heading, 0]}>
            <TrafficSignal phase={stop.index} reducedMotion={reducedMotion} />
          </group>
          <group position={stop.police} rotation={[0, stop.heading + Math.PI, 0]}>
            <TrafficPolice reducedMotion={reducedMotion} />
          </group>
          <group position={stop.barricade} rotation={[0, stop.heading + 0.4, 0]}>
            <Barricade />
          </group>
          <group position={stop.sign} rotation={[0, stop.heading, 0]}>
            <SignBoard />
          </group>
        </group>
      ))}

      <Cones positions={cones} />
    </group>
  );
}

/**
 * Street lights down the left verge.
 *
 * Spaced by arc length rather than by curve parameter, and suppressed near
 * each junction — otherwise a lamp post lands inside a traffic signal, a sign
 * gantry leg or a constable, which is what the overlapping roadside clutter
 * was.
 */
function StreetLights({ curve }: { curve: THREE.Curve<THREE.Vector3> }) {
  const lights = useMemo(() => {
    const point = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const side = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);

    const length = curve.getLength();
    const SPACING = 21;
    /** Keep this clear of every junction, in world units along the road. */
    const JUNCTION_CLEARANCE = 15;
    const last = LANDMARKS.length - 1;
    const junctionT = LANDMARKS.map((_, i) => i / last);

    const placed: { key: number; position: [number, number, number]; heading: number }[] = [];
    const count = Math.floor(length / SPACING);

    for (let i = 0; i < count; i += 1) {
      const t = (i * SPACING) / length;
      if (t > 1) break;
      // Distance along the road to the nearest junction.
      const nearest = junctionT.reduce(
        (best, jt) => Math.min(best, Math.abs(jt - t) * length),
        Infinity,
      );
      if (nearest < JUNCTION_CLEARANCE) continue;

      curve.getPointAt(t, point);
      curve.getTangentAt(t, tangent);
      side.crossVectors(tangent, up).normalize();
      placed.push({
        key: i,
        position: [
          point.x - side.x * ROAD.lampLateral,
          ROAD.surfaceY,
          point.z - side.z * ROAD.lampLateral,
        ],
        heading: Math.atan2(tangent.x, tangent.z),
      });
    }
    return placed;
  }, [curve]);

  return (
    <group>
      {lights.map((l) => (
        <group key={l.key} position={l.position} rotation={[0, l.heading, 0]}>
          <StreetLight />
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Scene
 * ------------------------------------------------------------------ */

/** Tracks which stop the rider is nearest, for the landmark highlight ring. */
function StopWatcher({
  progress,
  onStopChange,
}: {
  progress: React.RefObject<number>;
  onStopChange: (index: number) => void;
}) {
  const last = useRef(-1);
  useFrame(() => {
    const p = Math.min(1, Math.max(0, progress.current ?? 0));
    const stop = Math.round(p * (LANDMARKS.length - 1));
    if (stop !== last.current) {
      last.current = stop;
      onStopChange(stop);
    }
  });
  return null;
}

export default function TourScene({
  progress,
  reducedMotion = false,
  onHoldChange,
}: {
  progress: React.RefObject<number>;
  reducedMotion?: boolean;
  /** Reports the red-light hold up to the page. */
  onHoldChange?: ((holding: boolean, secondsLeft: number) => void) | undefined;
}) {
  const { scene } = useThree();
  const [activeStop, setActiveStop] = useState(0);

  // The route: a smooth curve through every landmark, in tour order.
  const curve = useMemo(() => {
    const points = LANDMARKS.map((l) => new THREE.Vector3(l.x, 0, l.z));
    return new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.3);
  }, []);

  /**
   * Place each landmark clear of the road.
   *
   * The route runs through the landmark coordinates, so the models must be
   * pushed aside or the carriageway passes through them. Picking a fixed
   * offset on the "outward" side is not enough: the ring loops back on itself
   * near Indiranagar and Cubbon Park, so a different leg of the road can still
   * cut through a platform parked on the correct side of its own leg.
   *
   * So each candidate position is tested against the entire sampled route and
   * the first one with real clearance wins — trying both sides, then stepping
   * further out. If nothing clears (it does, currently), the roomiest
   * candidate is used rather than failing.
   */
  const placements = useMemo<LandmarkPlacement[]>(() => {
    const last = LANDMARKS.length - 1;
    const point = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const side = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);

    // Sampled centreline, used for every clearance test below.
    const SAMPLES = 900;
    const road: THREE.Vector3[] = [];
    for (let i = 0; i <= SAMPLES; i += 1) road.push(curve.getPointAt(i / SAMPLES).clone());

    /** Closest the road centreline comes to a point, in the ground plane. */
    const distanceToRoad = (x: number, z: number) => {
      let min = Infinity;
      for (const r of road) {
        const d = Math.hypot(r.x - x, r.z - z);
        if (d < min) min = d;
      }
      return min;
    };

    const PLATFORM = LANDMARK_PLATFORM * LANDMARK_SCALE;
    const ROAD_EDGE = ROAD.halfWidth + ROAD.kerbWidth;
    const NEEDED = PLATFORM + ROAD_EDGE + 2;

    return LANDMARKS.map((landmark, i) => {
      const t = i / last;
      curve.getPointAt(t, point);
      curve.getTangentAt(t, tangent);
      side.crossVectors(tangent, up).normalize();
      const heading = Math.atan2(tangent.x, tangent.z);

      // Prefer the side facing away from the city centre; fall back to the
      // other, then step outward.
      const preferred = Math.sign(side.x * point.x + side.z * point.z) || 1;
      let best = { x: 0, z: 0, sign: preferred, clearance: -Infinity };

      for (const sign of [preferred, -preferred] as const) {
        for (const lateral of [19, 23, 27, 31, 36, 42]) {
          const x = point.x + side.x * lateral * sign;
          const z = point.z + side.z * lateral * sign;
          const clearance = distanceToRoad(x, z) - PLATFORM - ROAD_EDGE;
          if (clearance > best.clearance) best = { x, z, sign, clearance };
          if (distanceToRoad(x, z) >= NEEDED) {
            return {
              id: landmark.id,
              kind: landmark.kind,
              position: [x, 0, z] as [number, number, number],
              heading: heading + (sign > 0 ? -Math.PI / 2 : Math.PI / 2),
            };
          }
        }
      }

      return {
        id: landmark.id,
        kind: landmark.kind,
        position: [best.x, 0, best.z] as [number, number, number],
        heading: heading + (best.sign > 0 ? -Math.PI / 2 : Math.PI / 2),
      };
    });
  }, [curve]);

  // Curve parameter of each junction, shared by everything that has to line up
  // with them: buildings, lamps, the signal hold and the rider.
  const junctionT = useMemo(() => LANDMARKS.map((_, i) => i / (LANDMARKS.length - 1)), []);

  // Buildings line the route between junctions, avoiding every platform.
  const buildingSites = useMemo(
    () =>
      planBuildings({
        curve,
        junctionT,
        platforms: placements.map((pl) => ({
          x: pl.position[0],
          z: pl.position[2],
          radius: LANDMARK_PLATFORM * LANDMARK_SCALE,
        })),
      }),
    [curve, placements, junctionT],
  );

  useLayoutEffect(() => {
    // Daylight haze: pale, and far enough out that the road ahead stays clear.
    scene.fog = new THREE.Fog(SKY_HORIZON, 95, 420);
    scene.background = new THREE.Color(SKY_HORIZON);
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  return (
    <>
      <Sky />
      <StopWatcher progress={progress} onStopChange={setActiveStop} />

      {/* Midday sun, slightly off-axis so the models get a readable shaded side. */}
      <hemisphereLight args={[SKY_TOP, "#8a9a72", 1.15]} />
      <directionalLight position={[60, 90, 40]} intensity={2.1} color="#fff6e2" />
      {/* Weak fill from the opposite side to keep shadowed faces from going flat. */}
      <directionalLight position={[-50, 40, -30]} intensity={0.45} color="#cfe2f0" />

      {/* Ground plane, a touch greener than the verge so the horizon reads. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <circleGeometry args={[TOUR_RADIUS + 180, 72]} />
        <meshStandardMaterial color="#7c9460" roughness={0.98} />
      </mesh>

      <RoadsideBuildings sites={buildingSites} />
      <Road curve={curve} junctionT={junctionT} />
      <StreetLights curve={curve} />
      <Junctions curve={curve} reducedMotion={reducedMotion} />
      <ParkedCars curve={curve} junctionT={junctionT} />
      <RoadTraffic
        curve={curve}
        progress={progress}
        reducedMotion={reducedMotion}
        junctionT={junctionT}
      />
      <Landmarks placements={placements} active={activeStop} reducedMotion={reducedMotion} />
      <Rider
        curve={curve}
        progress={progress}
        reducedMotion={reducedMotion}
        junctionT={junctionT}
        onHoldChange={onHoldChange}
      />

      <EffectComposer enableNormalPass={false}>
        {/* Gentle in daylight: only the signal lamps and chrome should bloom. */}
        <Bloom intensity={0.42} luminanceThreshold={0.82} luminanceSmoothing={0.26} mipmapBlur />
        <Vignette offset={0.36} darkness={0.3} />
      </EffectComposer>
    </>
  );
}

// Warm the loader cache for every model the ride uses, so buildings and
// vehicles are not still arriving as the rider reaches them.
for (const url of PRELOAD_URLS) {
  useGLTF.preload(url);
}
