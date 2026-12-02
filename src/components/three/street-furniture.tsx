/**
 * Everything on the roadside: traffic signals, police, barricades, street
 * lights, signboards and the other vehicles sharing the road.
 *
 * This is where the scene connects to what the product is actually about. The
 * signals run a real red → amber → green cycle in the signal palette, and the
 * police stand at junctions directing traffic. Each junction's signal is
 * seeded from its index, so they aren't all in lockstep.
 */
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import {
  CAR_LENGTH,
  CARS,
  TRUCK_LENGTH,
  TRUCKS,
  fitToLength,
  type CarKey,
  type TruckKey,
} from "./model-catalog";
import { ROAD } from "./route-road";
import { aspectAt } from "./traffic-signals";

const SIGNAL_RED = "#ff4d4d";
const SIGNAL_AMBER = "#ffb020";
const SIGNAL_GREEN = "#00e5a0";
const DARK_LAMP = "#20262e";

/* ------------------------------------------------------------------ *
 * Traffic signal
 * ------------------------------------------------------------------ */

type LampState = 0 | 1 | 2; // red, amber, green

/**
 * A three-aspect signal on a cantilever pole.
 *
 * The head hangs over the middle lane — the rider's lane — at 5.4 units, just
 * above the 4.6-unit chase camera, so it sits dead ahead on the approach
 * rather than off at the roadside where it was too small to read. The lamps
 * are large and strongly emissive so bloom picks them up in daylight, and they
 * sit on a yellow backboard, which is what real signals use to stay legible
 * against a bright sky.
 */
export function TrafficSignal({
  phase = 0,
  reducedMotion = false,
}: {
  phase?: number;
  reducedMotion?: boolean;
}) {
  const lamps = useRef<(THREE.MeshStandardMaterial | null)[]>([null, null, null]);
  const current = useRef<LampState>(0);

  const colours = [SIGNAL_RED, SIGNAL_AMBER, SIGNAL_GREEN];

  const apply = (state: LampState) => {
    lamps.current.forEach((material, i) => {
      if (!material) return;
      const lit = i === state;
      material.color.set(lit ? colours[i]! : DARK_LAMP);
      material.emissive.set(lit ? colours[i]! : "#000000");
      // Bright enough to bloom against a midday sky.
      material.emissiveIntensity = lit ? 4.2 : 0;
    });
  };

  useFrame((frame) => {
    // Motion-sensitive visitors get a signal that holds green rather than one
    // that flashes through a cycle.
    if (reducedMotion) {
      if (current.current !== 2) {
        current.current = 2;
        apply(2);
      }
      return;
    }
    // Read the shared clock, so this lamp agrees with what the traffic and the
    // rider are doing at this junction.
    const { aspect } = aspectAt(phase, frame.clock.elapsedTime);
    const next: LampState = aspect === "red" ? 0 : aspect === "amber" ? 1 : 2;
    if (next !== current.current) {
      current.current = next;
      apply(next);
    }
  });

  // Reach from the pole, out past the kerb, to over the middle lane.
  const reach = ROAD.signalLateral;

  return (
    <group>
      {/* Post */}
      <mesh position={[0, 3.1, 0]}>
        <cylinderGeometry args={[0.13, 0.17, 6.2, 12]} />
        <meshStandardMaterial color="#454d5a" roughness={0.6} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.42, 0.46, 0.24, 14]} />
        <meshStandardMaterial color="#6b7380" roughness={0.85} />
      </mesh>

      {/* Cantilever arm, reaching over the carriageway */}
      <mesh position={[-reach / 2, 6.1, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.1, 0.1, reach, 10]} />
        <meshStandardMaterial color="#454d5a" roughness={0.6} metalness={0.5} />
      </mesh>
      {/* Gusset back to the post */}
      <mesh position={[-reach * 0.16, 5.6, 0]} rotation={[0, 0, -0.78]}>
        <cylinderGeometry args={[0.055, 0.055, 1.5, 8]} />
        <meshStandardMaterial color="#454d5a" roughness={0.65} metalness={0.45} />
      </mesh>
      {/* Drop to the head */}
      <mesh position={[-reach, 5.85, 0]}>
        <cylinderGeometry args={[0.07, 0.07, 0.6, 8]} />
        <meshStandardMaterial color="#454d5a" roughness={0.6} metalness={0.5} />
      </mesh>

      {/* Signal head over the middle lane */}
      <group position={[-reach, 4.5, 0]}>
        {/* Yellow backboard, for contrast against the sky */}
        <mesh position={[0, 0, -0.14]}>
          <boxGeometry args={[1.18, 2.9, 0.08]} />
          <meshStandardMaterial color="#e8c53a" roughness={0.7} />
        </mesh>
        {/* Housing */}
        <mesh>
          <boxGeometry args={[0.86, 2.6, 0.5]} />
          <meshStandardMaterial color="#20252c" roughness={0.75} />
        </mesh>
        {[0.82, 0, -0.82].map((y, i) => (
          <group key={y}>
            {/* Lens */}
            <mesh position={[0, y, 0.3]}>
              <sphereGeometry args={[0.27, 18, 14]} />
              <meshStandardMaterial
                ref={(material) => {
                  lamps.current[i] = material;
                }}
                color={i === 0 ? SIGNAL_RED : DARK_LAMP}
                emissive={i === 0 ? SIGNAL_RED : "#000000"}
                emissiveIntensity={i === 0 ? 4.2 : 0}
                roughness={0.25}
                toneMapped={false}
              />
            </mesh>
            {/* Hood over the lens */}
            <mesh position={[0, y + 0.16, 0.42]} rotation={[0.42, 0, 0]}>
              <cylinderGeometry args={[0.32, 0.32, 0.26, 14, 1, true, 0, Math.PI]} />
              <meshStandardMaterial color="#171b21" roughness={0.85} side={THREE.DoubleSide} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Traffic police
 * ------------------------------------------------------------------ */

/**
 * A traffic constable in the Bengaluru white-and-khaki, one arm raised to
 * stop traffic. The raised arm animates with a slow signalling motion.
 */
export function TrafficPolice({ reducedMotion = false }: { reducedMotion?: boolean }) {
  const arm = useRef<THREE.Group>(null);

  useFrame((frame) => {
    if (!arm.current || reducedMotion) return;
    // Slow beckon, not a wave — this is someone directing traffic.
    arm.current.rotation.x = -1.35 + Math.sin(frame.clock.elapsedTime * 1.1) * 0.22;
  });

  return (
    <group>
      {/* Khaki trousers */}
      {[-0.1, 0.1].map((x) => (
        <mesh key={x} position={[x, 0.42, 0]}>
          <capsuleGeometry args={[0.085, 0.6, 4, 8]} />
          <meshStandardMaterial color="#8a7a52" roughness={0.85} />
        </mesh>
      ))}
      {/* White uniform shirt */}
      <mesh position={[0, 1.08, 0]}>
        <capsuleGeometry args={[0.19, 0.44, 4, 12]} />
        <meshStandardMaterial color="#eef1f5" roughness={0.75} />
      </mesh>
      {/* Crossbelt */}
      <mesh position={[0, 1.08, 0.17]} rotation={[0, 0, 0.5]}>
        <boxGeometry args={[0.1, 0.62, 0.04]} />
        <meshStandardMaterial color="#f7fafc" roughness={0.6} />
      </mesh>
      {/* Left arm, down */}
      <mesh position={[-0.27, 1.02, 0]} rotation={[0.1, 0, 0.16]}>
        <capsuleGeometry args={[0.062, 0.46, 4, 8]} />
        <meshStandardMaterial color="#eef1f5" roughness={0.75} />
      </mesh>
      {/* Right arm, raised — the stop signal */}
      <group ref={arm} position={[0.27, 1.22, 0]} rotation={[-1.35, 0, 0]}>
        <mesh position={[0, 0.24, 0]}>
          <capsuleGeometry args={[0.062, 0.46, 4, 8]} />
          <meshStandardMaterial color="#eef1f5" roughness={0.75} />
        </mesh>
        {/* White glove */}
        <mesh position={[0, 0.54, 0]}>
          <sphereGeometry args={[0.085, 12, 10]} />
          <meshStandardMaterial color="#ffffff" roughness={0.6} />
        </mesh>
      </group>
      {/* Head and peaked cap */}
      <mesh position={[0, 1.45, 0]}>
        <sphereGeometry args={[0.135, 16, 14]} />
        <meshStandardMaterial color="#8d6346" roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.57, 0]}>
        <cylinderGeometry args={[0.15, 0.16, 0.1, 14]} />
        <meshStandardMaterial color="#eef1f5" roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.52, 0.13]} rotation={[0.18, 0, 0]}>
        <boxGeometry args={[0.26, 0.03, 0.12]} />
        <meshStandardMaterial color="#2c3340" roughness={0.6} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Barricade, cone, street light, signboard
 * ------------------------------------------------------------------ */

/** Police barricade: the striped trestle used at every checkpoint. */
export function Barricade() {
  return (
    <group>
      {[-0.5, 0.5].map((x) => (
        <mesh key={x} position={[x, 0.3, 0]} rotation={[0, 0, x > 0 ? 0.18 : -0.18]}>
          <boxGeometry args={[0.07, 0.62, 0.07]} />
          <meshStandardMaterial color="#5b6472" roughness={0.8} />
        </mesh>
      ))}
      {/* Striped plank */}
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[-0.48 + i * 0.24, 0.52, 0]}>
          <boxGeometry args={[0.24, 0.17, 0.06]} />
          <meshStandardMaterial color={i % 2 === 0 ? "#e8ebf0" : "#d8453a"} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

/** Instanced traffic cones — cheap, and there are a lot of them. */
export function Cones({ positions }: { positions: [number, number, number][] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  // Placed once; nothing animates, so no useFrame.
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    positions.forEach((p, i) => {
      dummy.position.set(p[0], p[1], p[2]);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [positions, dummy]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, Math.max(1, positions.length)]}>
      <coneGeometry args={[0.2, 0.6, 10]} />
      <meshStandardMaterial color="#f0612f" roughness={0.7} />
    </instancedMesh>
  );
}

/** Street light: a tall pole with a curved head, one per stretch. */
export function StreetLight() {
  return (
    <group>
      <mesh position={[0, 3.1, 0]}>
        <cylinderGeometry args={[0.08, 0.11, 6.2, 10]} />
        <meshStandardMaterial color="#59616f" roughness={0.6} metalness={0.45} />
      </mesh>
      <mesh position={[-0.7, 6.1, 0]} rotation={[0, 0, Math.PI / 2.35]}>
        <cylinderGeometry args={[0.07, 0.07, 1.6, 8]} />
        <meshStandardMaterial color="#59616f" roughness={0.6} metalness={0.45} />
      </mesh>
      <mesh position={[-1.35, 6.4, 0]} rotation={[0, 0, 0.1]}>
        <boxGeometry args={[0.62, 0.14, 0.3]} />
        <meshStandardMaterial color="#3d4451" roughness={0.7} />
      </mesh>
    </group>
  );
}

/**
 * Overhead direction gantry.
 *
 * The board hangs at 7.4 units, well above the 4.6-unit chase camera. The
 * first version sat at 3.6 on the road centreline, so the camera flew straight
 * through it and the screen filled with green — which is what "it stops when
 * the boards come" was describing.
 */
export function SignBoard() {
  return (
    <group>
      {/* Legs stand on the verges, not in the carriageway. */}
      {[-ROAD.gantryLeg, ROAD.gantryLeg].map((x) => (
        <mesh key={x} position={[x, 3.7, 0]}>
          <cylinderGeometry args={[0.1, 0.13, 7.4, 10]} />
          <meshStandardMaterial color="#59616f" roughness={0.65} metalness={0.4} />
        </mesh>
      ))}
      {/* Cross beam */}
      <mesh position={[0, 7.2, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.09, 0.09, ROAD.gantryLeg * 2, 10]} />
        <meshStandardMaterial color="#59616f" roughness={0.65} metalness={0.4} />
      </mesh>
      {/* Board */}
      <mesh position={[0, 7.4, 0]}>
        <boxGeometry args={[5.4, 1.5, 0.12]} />
        <meshStandardMaterial color="#1c6a4a" roughness={0.6} />
      </mesh>
      {/* White border, inset */}
      <mesh position={[0, 7.4, 0.07]}>
        <boxGeometry args={[5.1, 1.22, 0.02]} />
        <meshStandardMaterial color="#eef3f6" roughness={0.5} />
      </mesh>
      <mesh position={[0, 7.4, 0.085]}>
        <boxGeometry args={[4.95, 1.08, 0.02]} />
        <meshStandardMaterial color="#1c6a4a" roughness={0.55} />
      </mesh>
      {/* Two bars of implied lettering plus an arrow */}
      {[0.22, -0.18].map((y, i) => (
        <mesh key={y} position={[-0.5 + i * 0.3, 7.4 + y, 0.1]}>
          <boxGeometry args={[i === 0 ? 3.1 : 2.2, 0.17, 0.02]} />
          <meshStandardMaterial color="#eef3f6" roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[2.0, 7.4, 0.1]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.22, 0.4, 3]} />
        <meshStandardMaterial color="#eef3f6" roughness={0.5} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Other traffic on the road
 * ------------------------------------------------------------------ */

type VehicleKind = "car" | "auto" | "bus" | "truck";

/**
 * Kenney's kit has no auto-rickshaw, so "auto" borrows the smallest car body
 * and "bus" the largest van. Named here rather than inline so the substitution
 * is obvious when someone wonders where the rickshaws went.
 */
function carFor(kind: VehicleKind): CarKey {
  if (kind === "auto") return "taxi";
  if (kind === "bus") return "van";
  return "sedan";
}

function truckFor(_kind: VehicleKind): TruckKey {
  return "truck";
}

/**
 * A road vehicle, from Kenney's CC0 car kit.
 *
 * `kind` picks a silhouette; cars and trucks are scaled to a common on-road
 * length so they stay in proportion with the lanes and the vehicle spacing.
 * Each instance clones the cached scene, since the loader shares one object
 * between every user of a given file.
 */
export function Vehicle({ kind }: { kind: VehicleKind }) {
  const model = kind === "truck" ? TRUCKS[truckFor(kind)] : CARS[carFor(kind)];
  const { scene } = useGLTF(model.url);
  const object = useMemo(() => scene.clone(true), [scene]);
  const scale = fitToLength(model, kind === "truck" ? TRUCK_LENGTH : CAR_LENGTH);

  return (
    <group scale={scale} position={[0, -model.minY * scale, 0]}>
      <primitive object={object} />
    </group>
  );
}

/**
 * Vehicle bodies now come coloured in the models themselves, so this only
 * seeds which *model* gets picked, not a tint applied over it.
 */
const BODY_VARIANTS: VehicleKind[] = ["car", "car", "car", "auto", "bus", "truck"];

/**
 * Cars parked along the kerb near each landmark.
 *
 * Static, angled in to the kerb, and clear of the carriageway — they sit in the
 * gap between the edge line and the footpath. Gives the stops the lived-in look
 * the reference has, where vehicles are drawn up outside the buildings rather
 * than only moving down the road.
 */
export type ParkedBay = {
  key: string;
  position: [number, number, number];
  heading: number;
  kind: VehicleKind;
};

/**
 * Works out where cars are parked along the kerb near each stop.
 *
 * Exported and pure so the placement can be checked against the route without
 * rendering — a parked car that lands in the rider's lane is a bug you cannot
 * catch by reading the code.
 */
export function planParkedCars(
  curve: THREE.Curve<THREE.Vector3>,
  junctionT: number[],
): ParkedBay[] {
  let seed = 1337;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const probe = new THREE.Vector3();
  const length = curve.getLength();

  // Sampled centreline, for the clearance test below.
  const ROAD_SAMPLES = 900;
  const centreline: { x: number; z: number }[] = [];
  for (let i = 0; i <= ROAD_SAMPLES; i += 1) {
    curve.getPointAt(i / ROAD_SAMPLES, probe);
    centreline.push({ x: probe.x, z: probe.z });
  }
  const clearanceFrom = (x: number, z: number) => {
    let min = Infinity;
    for (const c of centreline) {
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < min) min = d;
    }
    return min;
  };
  /**
   * A bay must clear *every* part of the route, not just the stretch it was
   * measured from. The ring loops back near itself in places, so an offset
   * that clears its own leg can land on another one — which is how a parked
   * car ended up sitting in the rider's lane.
   */
  const NEEDED = ROAD.halfWidth + 2.6;

  const out: {
    key: string;
    position: [number, number, number];
    heading: number;
    kind: VehicleKind;
  }[] = [];

  junctionT.forEach((jt, j) => {
    // Two or three vehicles drawn up on the approach to this stop.
    const howMany = 2 + Math.floor(rand() * 2);
    for (let i = 0; i < howMany; i += 1) {
      // Spaced back along the kerb, past the zebra and the cones.
      const back = 16 + i * 6.5 + rand() * 2;
      const t = jt - back / length;
      if (t <= 0 || t >= 1) continue;

      curve.getPointAt(t, point);
      curve.getTangentAt(t, tangent);
      side.crossVectors(tangent, up).normalize();

      // Try the right-hand kerb first, then the left, then further out.
      const jitter = rand() * 0.5;
      let bay: { x: number; z: number } | null = null;
      for (const sign of [1, -1]) {
        for (const step of [0, 2.5, 5, 8]) {
          const lateral = ROAD.halfWidth + ROAD.kerbWidth + 1.5 + jitter + step;
          const x = point.x + side.x * lateral * sign;
          const z = point.z + side.z * lateral * sign;
          if (clearanceFrom(x, z) >= NEEDED) {
            bay = { x, z };
            break;
          }
        }
        if (bay) break;
      }
      // Nowhere clear on this approach: leave the kerb empty rather than park
      // a car somewhere the rider will ride straight through it.
      if (!bay) continue;

      const r = rand();
      out.push({
        key: `${j}:${i}`,
        position: [bay.x, ROAD.surfaceY, bay.z],
        // Angled slightly in to the kerb, as parked cars are.
        heading: Math.atan2(tangent.x, tangent.z) + (rand() - 0.5) * 0.18,
        // Parked: mostly cars, the odd van.
        kind: r > 0.84 ? "bus" : "car",
      });
    }
  });

  return out;
}

/**
 * Cars parked along the kerb near each landmark.
 *
 * Static, angled in to the kerb, and clear of the carriageway — they sit in the
 * gap between the edge line and the footpath. Gives the stops the lived-in look
 * the reference has, where vehicles are drawn up outside the buildings rather
 * than only moving down the road.
 */
export function ParkedCars({
  curve,
  junctionT,
}: {
  curve: THREE.Curve<THREE.Vector3>;
  junctionT: number[];
}) {
  const bays = useMemo(() => planParkedCars(curve, junctionT), [curve, junctionT]);

  return (
    <group>
      {bays.map((bay) => (
        <group key={bay.key} position={bay.position} rotation={[0, bay.heading, 0]}>
          <Vehicle kind={bay.kind} />
        </group>
      ))}
    </group>
  );
}

/**
 * Traffic sharing the route. Each vehicle sits at a fixed arc-length offset
 * and crawls forward, so the road is never empty but nothing races past the
 * rider. Oncoming vehicles run in the opposite lane, facing the other way.
 */
export function RoadTraffic({
  curve,
  progress,
  reducedMotion,
  junctionT,
  count = 18,
}: {
  curve: THREE.Curve<THREE.Vector3>;
  /** The rider's position along the route, so traffic stays around them. */
  progress: React.RefObject<number>;
  reducedMotion: boolean;
  /** Curve parameter of each junction, for the signal hold. */
  junctionT: number[];
  count?: number;
}) {
  const group = useRef<THREE.Group>(null);

  const vehicles = useMemo(() => {
    // Deterministic so the scene is identical every load.
    let seed = 4242;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    const perLane = Math.ceil(count / 2);
    return Array.from({ length: count }, (_, i) => {
      const kind = BODY_VARIANTS[Math.floor(rand() * BODY_VARIANTS.length)] ?? "car";
      // Alternate lanes, then take the next free slot in that lane. Slots are
      // a fixed arc-length apart and every vehicle in a lane moves at the same
      // speed, so the spacing can never close up. Giving each vehicle its own
      // speed is what let cars, autos and buses drive through one another.
      const lane = i % 2;
      const slot = Math.floor(i / 2) - perLane / 2;
      return {
        kind,
        oncoming: lane === 1,
        arcOffset: slot * ROAD.vehicleSpacing,
      };
    });
  }, [count]);

  const scratch = useMemo(
    () => ({
      point: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      side: new THREE.Vector3(),
      // Hoisted: this used to be allocated per vehicle per frame.
      up: new THREE.Vector3(0, 1, 0),
    }),
    [],
  );

  const curveLength = useMemo(() => curve.getLength(), [curve]);

  /**
   * Accumulated travel. Advanced only while the signal allows it, so a red
   * light genuinely stops the traffic instead of the whole stream sliding on.
   * Derived from a running total rather than from `time` directly, because
   * pausing a time-derived position would make everything jump when it
   * resumed.
   */
  const travelled = useRef(0);

  const place = (delta: number, time: number) => {
    const node = group.current;
    if (!node) return;
    const rider = Math.min(1, Math.max(0, progress.current ?? 0));

    /*
     * The junction *ahead* of the rider governs the stream — the same one the
     * rider is held at.
     *
     * This used to pick the nearest junction in either direction, which could
     * be one already passed. The rider would then be sitting at a red light
     * while the traffic around them kept moving, because the two were reading
     * different junctions.
     */
    let governing = -1;
    for (let i = 0; i < junctionT.length; i += 1) {
      const jt = junctionT[i];
      if (jt === undefined) continue;
      if (jt >= rider - 1e-4) {
        governing = i;
        break;
      }
    }
    const held = !reducedMotion && governing >= 0 && aspectAt(governing, time).stop;
    if (!held) travelled.current += delta * ROAD.trafficSpeed;
    const drift = travelled.current / curveLength;

    node.children.forEach((child, i) => {
      const v = vehicles[i];
      if (!v) return;
      const direction = v.oncoming ? -1 : 1;
      // Positioned relative to the rider, so the wrap-around happens far off
      // screen instead of teleporting a vehicle across the whole route.
      const t = (((rider + v.arcOffset / curveLength + drift * direction) % 1) + 1) % 1;
      curve.getPointAt(t, scratch.point);
      curve.getTangentAt(t, scratch.tangent);
      scratch.side.crossVectors(scratch.tangent, scratch.up).normalize();
      // Outer lanes only. The middle lane is the rider's, so nothing can come
      // up behind a stationary bike and drive through it.
      const lane = v.oncoming ? ROAD.lanes.right : ROAD.lanes.left;
      child.position.copy(scratch.point).addScaledVector(scratch.side, lane).setY(ROAD.surfaceY);
      const heading = Math.atan2(scratch.tangent.x, scratch.tangent.z);
      child.rotation.y = v.oncoming ? heading + Math.PI : heading;
    });
  };

  useFrame((frame, delta) => {
    // Clamp delta so a backgrounded tab does not jump the whole stream.
    place(reducedMotion ? 0 : Math.min(delta, 1 / 20), frame.clock.elapsedTime);
  });

  return (
    <group ref={group}>
      {vehicles.map((v, i) => (
        <group key={i}>
          <Vehicle kind={v.kind} />
        </group>
      ))}
    </group>
  );
}
