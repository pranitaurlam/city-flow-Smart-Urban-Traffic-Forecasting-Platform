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
import { Bloom, EffectComposer, HueSaturation, SMAA, Vignette } from "@react-three/postprocessing";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { LANDMARKS, TOUR_RADIUS } from "./landmarks";
import { PRELOAD_URLS, TREES, fitToHeight } from "./model-catalog";
import { Landmarks, type LandmarkPlacement } from "./landmark-models";
import { Rider } from "./rider";
import { RoadsideBuildings, planBuildings } from "./roadside-buildings";
import { ROAD, buildCentreDashes, buildRibbon, buildZebra, halfWidthAt } from "./route-road";
import { useModel } from "./use-model";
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

/* Late afternoon rather than flat midday: a warm key light and long shadows
   read as a real time of day, and give the models form. */
const SKY_TOP = "#4e93cf";
const SKY_HORIZON = "#cfe3ef";
const SKY_WARM = "#ffd9a8";
const SUN_COLOUR = "#ffe0b2";

/** Sun position relative to the rider. Low and to one side, for long shadows. */
const SUN_OFFSET = new THREE.Vector3(-58, 48, 34);

/* ------------------------------------------------------------------ *
 * Sky
 * ------------------------------------------------------------------ */

/**
 * Sky dome.
 *
 * A two-stop gradient read as flat paper, so this adds the things that make a
 * real sky: a warm band at the horizon, a sun disc with a falloff glow around
 * it, and a slight desaturation towards the haze. Still one draw call.
 */
function Sky({ sunDirection }: { sunDirection: THREE.Vector3 }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          top: { value: new THREE.Color(SKY_TOP) },
          horizon: { value: new THREE.Color(SKY_HORIZON) },
          warm: { value: new THREE.Color(SKY_WARM) },
          sun: { value: sunDirection.clone().normalize() },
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
          uniform vec3 warm;
          uniform vec3 sun;
          void main() {
            vec3 dir = normalize(vWorld);
            float h = clamp(dir.y, 0.0, 1.0);

            // Zenith to horizon, eased so the gradient tightens near the ground.
            vec3 col = mix(horizon, top, pow(h, 0.42));

            // Warm band sitting on the horizon.
            col = mix(col, warm, pow(1.0 - h, 7.0) * 0.85);

            // Sun: a soft bloom, then a hard disc inside it.
            float d = max(dot(dir, sun), 0.0);
            col += warm * pow(d, 220.0) * 1.4;
            col += warm * pow(d, 9.0) * 0.18;

            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [sunDirection],
  );
  useLayoutEffect(() => () => material.dispose(), [material]);

  return (
    <mesh material={material} renderOrder={-1}>
      <sphereGeometry args={[TOUR_RADIUS + 260, 32, 20]} />
    </mesh>
  );
}

/**
 * The sun, and the shadow camera that follows the rider.
 *
 * A single directional light covering the whole 600-unit route would need a
 * vast shadow frustum and the map would be mush. Instead the light tracks the
 * rider with a tight frustum, so the shadows near the camera stay sharp.
 */
function SunLight({
  progress,
  curve,
}: {
  progress: React.RefObject<number>;
  curve: THREE.Curve<THREE.Vector3>;
}) {
  const light = useRef<THREE.DirectionalLight>(null);
  const focus = useMemo(() => new THREE.Vector3(), []);
  const target = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    const node = light.current;
    if (!node) return;
    curve.getPointAt(Math.min(1, Math.max(0, progress.current ?? 0)), focus);
    // Keep the light a fixed offset from the rider so the frustum is always
    // centred on what is actually on screen.
    node.position.set(focus.x + SUN_OFFSET.x, SUN_OFFSET.y, focus.z + SUN_OFFSET.z);
    target.position.copy(focus);
    target.updateMatrixWorld();
  });

  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={light}
        target={target}
        intensity={2.6}
        color={SUN_COLOUR}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.035}
        shadow-camera-near={1}
        shadow-camera-far={190}
        shadow-camera-left={-62}
        shadow-camera-right={62}
        shadow-camera-top={62}
        shadow-camera-bottom={-62}
      />
    </>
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
      <mesh geometry={verge} receiveShadow>
        <meshStandardMaterial color="#6f8a53" roughness={0.95} />
      </mesh>
      <mesh geometry={surface} receiveShadow>
        <meshStandardMaterial color="#4a4e55" roughness={0.88} metalness={0.04} />
      </mesh>
      <mesh geometry={kerbLeft} receiveShadow>
        <meshStandardMaterial color="#c9cdd4" roughness={0.8} />
      </mesh>
      <mesh geometry={kerbRight} receiveShadow>
        <meshStandardMaterial color="#c9cdd4" roughness={0.8} />
      </mesh>
      <mesh geometry={dividerLeft} receiveShadow>
        <meshStandardMaterial color="#f0f3f7" roughness={0.6} />
      </mesh>
      <mesh geometry={dividerRight} receiveShadow>
        <meshStandardMaterial color="#f0f3f7" roughness={0.6} />
      </mesh>
      <mesh geometry={edgeLeft} receiveShadow>
        <meshStandardMaterial color="#e9edf2" roughness={0.65} />
      </mesh>
      <mesh geometry={edgeRight} receiveShadow>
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
        <mesh key={i} geometry={geometry} receiveShadow>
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

/**
 * Trees down both verges, between the kerb and the buildings.
 *
 * Bengaluru's arterial roads are tree-lined, and a bare grass verge is the
 * main thing that made the open stretches read as a game level rather than a
 * city. Planted on the same rules as everything else: clear of the junctions,
 * and offset from the lamp posts so a trunk never grows through one.
 */
function VergeTrees({
  curve,
  junctionT,
}: {
  curve: THREE.Curve<THREE.Vector3>;
  junctionT: number[];
}) {
  const planted = useMemo(() => {
    let seed = 24601;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };

    const point = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const side = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const length = curve.getLength();

    const SPACING = 13;
    const JUNCTION_CLEARANCE = 15;
    /** Lamp posts sit on a 21-unit pitch; keep clear of them. */
    const LAMP_PITCH = 21;
    const LAMP_CLEARANCE = 5;

    const out: {
      key: string;
      position: [number, number, number];
      kind: number;
      height: number;
    }[] = [];

    const count = Math.floor(length / SPACING);
    for (let i = 0; i < count; i += 1) {
      const along = i * SPACING;
      const t = along / length;
      if (t >= 1) break;

      const nearestJunction = junctionT.reduce(
        (best, jt) => Math.min(best, Math.abs(jt - t) * length),
        Infinity,
      );
      if (nearestJunction < JUNCTION_CLEARANCE) continue;

      // Distance to the nearest lamp post on the same pitch.
      const lampGap = Math.abs(((along + LAMP_PITCH / 2) % LAMP_PITCH) - LAMP_PITCH / 2);

      curve.getPointAt(t, point);
      curve.getTangentAt(t, tangent);
      side.crossVectors(tangent, up).normalize();

      for (const sign of [-1, 1]) {
        // The lamp posts are only on the left verge.
        if (sign === -1 && lampGap < LAMP_CLEARANCE) continue;
        if (rand() > 0.82) continue;

        const lateral = (11.5 + rand() * 1.8) * sign;
        out.push({
          key: `${i}:${sign}`,
          position: [point.x + side.x * lateral, ROAD.surfaceY, point.z + side.z * lateral],
          kind: Math.floor(rand() * 3),
          height: 5.5 + rand() * 4,
        });
      }
    }
    return out;
  }, [curve, junctionT]);

  return (
    <group>
      {planted.map((tree) => (
        <VergeTree key={tree.key} position={tree.position} kind={tree.kind} height={tree.height} />
      ))}
    </group>
  );
}

/** One verge tree, scaled to a real height from the catalogue. */
function VergeTree({
  position,
  kind,
  height,
}: {
  position: [number, number, number];
  kind: number;
  height: number;
}) {
  const model = TREES[kind % TREES.length] ?? TREES[0]!;
  const object = useModel(model.url);
  const { scale } = fitToHeight(model, height);
  return (
    <group position={position} scale={scale}>
      <primitive object={object} />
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
    scene.fog = new THREE.Fog(SKY_HORIZON, 110, 460);
    scene.background = new THREE.Color(SKY_HORIZON);
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  return (
    <>
      <Sky sunDirection={SUN_OFFSET} />
      <StopWatcher progress={progress} onStopChange={setActiveStop} />

      {/* Sky and ground bounce. Keeps shadowed faces coloured rather than black. */}
      <hemisphereLight args={[SKY_TOP, "#7d8a60", 0.95]} />
      {/* The key light, tracking the rider so its shadow map stays sharp. */}
      <SunLight progress={progress} curve={curve} />
      {/* Cool fill from the opposite side, so shade reads as shade and not void. */}
      <directionalLight position={[70, 36, -40]} intensity={0.38} color="#bcd8ee" />

      {/* Ground plane, a touch greener than the verge so the horizon reads. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <circleGeometry args={[TOUR_RADIUS + 180, 72]} />
        <meshStandardMaterial color="#7f9663" roughness={0.98} />
      </mesh>

      <RoadsideBuildings sites={buildingSites} />
      <Road curve={curve} junctionT={junctionT} />
      <StreetLights curve={curve} />
      <VergeTrees curve={curve} junctionT={junctionT} />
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

      <EffectComposer enableNormalPass={false} multisampling={0}>
        {/* Gentle in daylight: only the signal lamps and chrome should bloom. */}
        <Bloom intensity={0.5} luminanceThreshold={0.78} luminanceSmoothing={0.3} mipmapBlur />
        {/* A little extra saturation, since ACES pulls colour out of midtones. */}
        <HueSaturation saturation={0.12} />
        <Vignette offset={0.32} darkness={0.34} />
        {/* Last in the chain: edges, after everything else has been composited.
            The canvas runs with MSAA off, so without this the kerbs and
            lamp posts crawl with jaggies. */}
        <SMAA />
      </EffectComposer>
    </>
  );
}

// Warm the loader cache for every model the ride uses, so buildings and
// vehicles are not still arriving as the rider reaches them.
for (const url of PRELOAD_URLS) {
  useGLTF.preload(url);
}
