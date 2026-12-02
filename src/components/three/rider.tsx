/**
 * The rider: a motorbike, the person on it, and the camera that follows them.
 *
 * Scroll position maps directly to distance along the route, so the rider is
 * always exactly where the copy says they are. The bike leans into bends, the
 * wheels turn at the speed it is actually travelling, and the camera trails
 * behind and above — a chase shot rather than a free-flying camera, so the
 * journey reads as one continuous ride from one landmark to the next.
 */
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { BIKE_LENGTH, MOTORCYCLE, MOTORCYCLE_WHEELS, fitToLength } from "./model-catalog";
import { ROAD } from "./route-road";
import { aspectAt } from "./traffic-signals";

const UP = new THREE.Vector3(0, 1, 0);

/** How far before a junction the bike stops, in world units. */
const STOP_LINE_SETBACK = 9;

/**
 * Top speed, world units per second. Caps how fast the bike can close the gap
 * on the scroll position, so pulling away from a signal looks like riding off
 * rather than teleporting.
 */
const MAX_SPEED = 26;

/**
 * The rider's motorbike — Kenney's CC0 model, with a rider built on top.
 *
 * The glTF exposes its wheels as named nodes (`wheel-front`, `wheel-back`), so
 * they can be spun individually about their own axles. The model is scaled so
 * its longest axis matches BIKE_LENGTH and lifted by its own `minY`, because
 * Kenney authors vehicles with the origin at axle height rather than on the
 * ground.
 */
function Motorbike({
  frontWheel,
  rearWheel,
}: {
  frontWheel: React.RefObject<THREE.Object3D | null>;
  rearWheel: React.RefObject<THREE.Object3D | null>;
}) {
  const { scene } = useGLTF(MOTORCYCLE.url);

  // One clone per mount: the cached scene is shared, so mutating it directly
  // would move every other user of the same model.
  const model = useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        node.castShadow = false;
        node.receiveShadow = false;
      }
    });
    return copy;
  }, [scene]);

  // Hand the wheel nodes back out so the rig can turn them.
  useLayoutEffect(() => {
    frontWheel.current = model.getObjectByName(MOTORCYCLE_WHEELS.front) ?? null;
    rearWheel.current = model.getObjectByName(MOTORCYCLE_WHEELS.back) ?? null;
  }, [model, frontWheel, rearWheel]);

  const scale = fitToLength(MOTORCYCLE, BIKE_LENGTH);

  return (
    <group>
      <group scale={scale} position={[0, -MOTORCYCLE.minY * scale, 0]}>
        <primitive object={model} />
      </group>
      {/* Rider, sized to the scaled bike. */}
      <group position={[0, 0, -0.1 * scale]} scale={scale}>
        {[-0.16, 0.16].map((x) => (
          <group key={x}>
            <mesh position={[x, 0.52, -0.02]} rotation={[-0.62, 0, 0]}>
              <capsuleGeometry args={[0.075, 0.3, 4, 8]} />
              <meshStandardMaterial color="#2f3d57" roughness={0.82} />
            </mesh>
            <mesh position={[x, 0.3, 0.2]} rotation={[0.5, 0, 0]}>
              <capsuleGeometry args={[0.065, 0.26, 4, 8]} />
              <meshStandardMaterial color="#2f3d57" roughness={0.82} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.98, 0.06]} rotation={[0.34, 0, 0]}>
          <capsuleGeometry args={[0.18, 0.38, 4, 12]} />
          <meshStandardMaterial color="#1f6f5c" roughness={0.74} />
        </mesh>
        <mesh position={[0, 1.04, -0.2]} rotation={[0.34, 0, 0]}>
          <boxGeometry args={[0.28, 0.34, 0.15]} />
          <meshStandardMaterial color="#39414f" roughness={0.86} />
        </mesh>
        {[-0.26, 0.26].map((x) => (
          <group key={x}>
            <mesh position={[x, 1.02, 0.24]} rotation={[0.95, 0, 0]}>
              <capsuleGeometry args={[0.058, 0.24, 4, 8]} />
              <meshStandardMaterial color="#1f6f5c" roughness={0.74} />
            </mesh>
            <mesh position={[x * 1.1, 0.9, 0.54]} rotation={[1.35, 0, 0]}>
              <capsuleGeometry args={[0.05, 0.26, 4, 8]} />
              <meshStandardMaterial color="#d9a07c" roughness={0.8} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 1.36, 0.12]}>
          <sphereGeometry args={[0.19, 18, 16]} />
          <meshStandardMaterial color="#eef2f7" roughness={0.26} metalness={0.2} />
        </mesh>
        <mesh position={[0, 1.32, 0.27]} rotation={[0.12, 0, 0]}>
          <boxGeometry args={[0.26, 0.12, 0.08]} />
          <meshStandardMaterial color="#1b2838" roughness={0.1} metalness={0.85} />
        </mesh>
        <mesh position={[0, 1.23, 0.24]} rotation={[0.3, 0, 0]}>
          <boxGeometry args={[0.19, 0.1, 0.11]} />
          <meshStandardMaterial color="#eef2f7" roughness={0.26} metalness={0.2} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Drives the rider along the curve and trails the camera behind it.
 *
 * `progress` is scroll position, 0..1, mapped straight onto arc length. The
 * bike's own transform is lerped toward the target each frame so that flicking
 * the scrollbar doesn't teleport it.
 */
export function Rider({
  curve,
  progress,
  reducedMotion,
  junctionT,
  onHoldChange,
}: {
  curve: THREE.Curve<THREE.Vector3>;
  progress: React.RefObject<number>;
  reducedMotion: boolean;
  /** Curve parameter of each junction, in route order. */
  junctionT: number[];
  /** Reports the red-light hold so the page can tell the reader why they stopped. */
  onHoldChange?: ((holding: boolean, secondsLeft: number) => void) | undefined;
}) {
  const group = useRef<THREE.Group>(null);
  const frontWheel = useRef<THREE.Object3D | null>(null);
  const rearWheel = useRef<THREE.Object3D | null>(null);
  const { camera } = useThree();

  const state = useMemo(
    () => ({
      t: 0,
      point: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      side: new THREE.Vector3(),
      ahead: new THREE.Vector3(),
      aheadTangent: new THREE.Vector3(),
      target: new THREE.Vector3(),
      camWant: new THREE.Vector3(),
      camLook: new THREE.Vector3(),
      lean: 0,
      /** Set once so the first frame is already framed correctly. */
      seeded: false,
      /** Last reported hold, so the callback only fires on a real change. */
      heldAt: -1,
      holding: false,
    }),
    [],
  );

  useFrame((frame, delta) => {
    const frameTime = frame.clock.elapsedTime;
    const node = group.current;
    if (!node) return;
    const step = Math.min(delta, 1 / 20);

    let want = Math.min(1, Math.max(0, progress.current ?? 0));

    /*
     * Red-light hold.
     *
     * Find the first junction ahead of where the bike currently is. If its
     * signal is showing stop and the scroll would carry the rider past the
     * stop line, clamp to the line and wait there — scrolling further does
     * nothing until the signal releases. The rider is held by the same clock
     * that drives the lamp, so the light on screen always matches the wait.
     */
    let holding = false;
    let secondsLeft = 0;
    if (!reducedMotion) {
      const length = curve.getLength();
      const stopBack = STOP_LINE_SETBACK / length;
      for (let i = 0; i < junctionT.length; i += 1) {
        const jt = junctionT[i];
        if (jt === undefined) continue;
        const line = jt - stopBack;
        // Only junctions ahead of the bike, and only ones the scroll reaches.
        if (line <= state.t - 1e-4 || want <= line) continue;
        const reading = aspectAt(i, frameTime);
        if (reading.stop) {
          want = line;
          holding = true;
          secondsLeft = reading.remaining;
          // Hold the stored position at the line too, so nothing accumulates
          // while waiting.
          if (state.t > line) state.t = line;
        }
        break;
      }
    }

    // Ease toward the scroll target rather than snapping to it, but never
    // faster than a bike actually travels. Without the speed cap, scroll kept
    // banking up behind a red light and the bike shot off the moment it turned
    // green, covering the queued distance in a few frames.
    const prevT = state.t;
    if (reducedMotion) {
      state.t = want;
    } else {
      const eased = state.t + (want - state.t) * Math.min(1, step * 3.2);
      const maxStep = (MAX_SPEED * step) / curve.getLength();
      const delta = eased - state.t;
      state.t += Math.max(-maxStep, Math.min(maxStep, delta));
    }

    // Report the hold at most once a second, and on every change of state.
    if (onHoldChange) {
      const whole = Math.ceil(secondsLeft);
      if (holding !== state.holding || (holding && whole !== state.heldAt)) {
        state.holding = holding;
        state.heldAt = whole;
        onHoldChange(holding, whole);
      }
    }

    curve.getPointAt(state.t, state.point);
    curve.getTangentAt(state.t, state.tangent);
    state.side.crossVectors(state.tangent, UP).normalize();

    // The middle lane is the rider's alone; ambient traffic uses the outer two.
    state.target
      .copy(state.point)
      .addScaledVector(state.side, ROAD.lanes.middle)
      .setY(ROAD.surfaceY);

    // Snap on the first frame, ease afterwards.
    node.position.lerp(state.target, state.seeded ? 0.2 : 1);
    state.seeded = true;

    // Face along the road.
    const heading = Math.atan2(state.tangent.x, state.tangent.z);
    node.rotation.y = heading;

    // Lean: compare the tangent a little further on to get curvature.
    const aheadT = Math.min(1, state.t + 0.004);
    curve.getTangentAt(aheadT, state.aheadTangent);
    const turn = Math.atan2(state.aheadTangent.x, state.aheadTangent.z) - heading;
    const wrapped = Math.atan2(Math.sin(turn), Math.cos(turn));
    state.lean += (THREE.MathUtils.clamp(wrapped * 9, -0.42, 0.42) - state.lean) * 0.08;
    node.rotation.z = -state.lean;

    // Wheels turn at the speed actually travelled this frame. Each spins about
    // its own axle; rotating a shared parent would orbit them round the frame.
    const travelled = Math.abs(state.t - prevT) * curve.getLength();
    if (!reducedMotion && travelled > 0) {
      const spin = travelled / 0.33;
      if (frontWheel.current) frontWheel.current.rotation.x += spin;
      if (rearWheel.current) rearWheel.current.rotation.x += spin;
    }

    // --- Chase camera ---
    // Look further up the road than the bike itself, so the rider sits low in
    // frame and the approaching junction is visible.
    const lookT = Math.min(1, state.t + 0.02);
    curve.getPointAt(lookT, state.ahead);
    state.camLook.copy(state.ahead).addScaledVector(state.side, ROAD.lanes.middle).setY(2.1);
    // Behind, above and a little inboard. Clears the signal heads at 4.3 and
    // passes under the sign gantries at 7.4.
    state.camWant
      .copy(node.position)
      .addScaledVector(state.tangent, -8.6)
      .addScaledVector(state.side, 1.3)
      .setY(4.6);

    if (state.seeded) {
      camera.position.lerp(state.camWant, reducedMotion ? 1 : 0.075);
    } else {
      camera.position.copy(state.camWant);
    }
    camera.lookAt(state.camLook);
  });

  return (
    <group ref={group}>
      <Motorbike frontWheel={frontWheel} rearWheel={rearWheel} />
      {/* Contact shadow: cheaper and steadier than a real shadow map here. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <circleGeometry args={[0.85, 20]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.26} />
      </mesh>
    </group>
  );
}
