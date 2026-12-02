/**
 * Cubbon Park — the last stop on the ride.
 *
 * The other landmarks are architecture; this one is people. Dense canopy,
 * winding paths, benches, walkers, couples and dogs, so the ride finishes
 * somewhere alive rather than at another empty building.
 *
 * Everything is seeded, so the park is identical on every load and the server
 * and client agree. Walkers move along looping paths; the rest is static,
 * which keeps a few hundred figures affordable.
 */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

import { TREES, fitToHeight } from "./model-catalog";
import { useModel } from "./use-model";

/** Clothing, picked to read as a crowd rather than a uniform. */
const SHIRTS = [
  "#c94f3d",
  "#2f6f5f",
  "#2e5f8a",
  "#d8a23a",
  "#7c4a86",
  "#e0e4ea",
  "#3a4350",
  "#b4453a",
  "#4f7a4a",
];
const TROUSERS = ["#2f3d57", "#3a3f46", "#5b4632", "#6b6f78", "#243349"];
const SKIN = ["#8d6346", "#a97c58", "#6f4b32", "#c99a74"];

function pick<T>(list: T[], r: number): T {
  return list[Math.floor(r * list.length) % list.length]!;
}

/**
 * One person. Deliberately simple — at the camera distances the tour uses, a
 * recognisable silhouette and a distinct colour do more than geometry.
 */
function Person({
  shirt,
  trousers,
  skin,
  height = 1,
  seated = false,
}: {
  shirt: string;
  trousers: string;
  skin: string;
  height?: number;
  seated?: boolean;
}) {
  if (seated) {
    return (
      <group scale={height}>
        {/* Thighs forward, shins down — sitting on a bench */}
        {[-0.1, 0.1].map((x) => (
          <group key={x}>
            <mesh position={[x, 0.46, 0.16]} rotation={[1.45, 0, 0]}>
              <capsuleGeometry args={[0.07, 0.3, 4, 8]} />
              <meshStandardMaterial color={trousers} roughness={0.85} />
            </mesh>
            <mesh position={[x, 0.22, 0.32]}>
              <capsuleGeometry args={[0.065, 0.3, 4, 8]} />
              <meshStandardMaterial color={trousers} roughness={0.85} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.76, 0]}>
          <capsuleGeometry args={[0.16, 0.34, 4, 10]} />
          <meshStandardMaterial color={shirt} roughness={0.8} />
        </mesh>
        <mesh position={[0, 1.08, 0.02]}>
          <sphereGeometry args={[0.12, 14, 12]} />
          <meshStandardMaterial color={skin} roughness={0.75} />
        </mesh>
      </group>
    );
  }

  return (
    <group scale={height}>
      {[-0.08, 0.08].map((x) => (
        <mesh key={x} position={[x, 0.36, 0]}>
          <capsuleGeometry args={[0.07, 0.56, 4, 8]} />
          <meshStandardMaterial color={trousers} roughness={0.85} />
        </mesh>
      ))}
      <mesh position={[0, 1.0, 0]}>
        <capsuleGeometry args={[0.17, 0.46, 4, 10]} />
        <meshStandardMaterial color={shirt} roughness={0.8} />
      </mesh>
      {[-0.22, 0.22].map((x) => (
        <mesh key={x} position={[x, 0.98, 0]} rotation={[0, 0, x > 0 ? -0.12 : 0.12]}>
          <capsuleGeometry args={[0.055, 0.42, 4, 8]} />
          <meshStandardMaterial color={shirt} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 1.38, 0]}>
        <sphereGeometry args={[0.125, 14, 12]} />
        <meshStandardMaterial color={skin} roughness={0.75} />
      </mesh>
    </group>
  );
}

/** A dog, four legs and a tail. Small, but unmistakable at this scale. */
function Dog({ coat }: { coat: string }) {
  return (
    <group>
      <mesh position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <capsuleGeometry args={[0.11, 0.3, 4, 8]} />
        <meshStandardMaterial color={coat} roughness={0.9} />
      </mesh>
      {[
        [-0.08, 0.17],
        [0.08, 0.17],
        [-0.08, -0.15],
        [0.08, -0.15],
      ].map(([x, z]) => (
        <mesh key={`${x}:${z}`} position={[x!, 0.14, z!]}>
          <cylinderGeometry args={[0.028, 0.028, 0.28, 6]} />
          <meshStandardMaterial color={coat} roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 0.46, 0.22]}>
        <sphereGeometry args={[0.1, 12, 10]} />
        <meshStandardMaterial color={coat} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.5, 0.3]}>
        <boxGeometry args={[0.07, 0.06, 0.1]} />
        <meshStandardMaterial color="#2b2520" roughness={0.9} />
      </mesh>
      {/* Ears */}
      {[-0.06, 0.06].map((x) => (
        <mesh key={x} position={[x, 0.54, 0.2]}>
          <boxGeometry args={[0.04, 0.08, 0.02]} />
          <meshStandardMaterial color={coat} roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 0.44, -0.2]} rotation={[0.7, 0, 0]}>
        <cylinderGeometry args={[0.02, 0.03, 0.22, 6]} />
        <meshStandardMaterial color={coat} roughness={0.9} />
      </mesh>
    </group>
  );
}

/** A park bench: slatted seat and back on cast ends. */
function Bench() {
  return (
    <group>
      {[-0.7, 0.7].map((x) => (
        <mesh key={x} position={[x, 0.22, 0]}>
          <boxGeometry args={[0.09, 0.44, 0.5]} />
          <meshStandardMaterial color="#4a5260" roughness={0.8} />
        </mesh>
      ))}
      {[-0.16, 0, 0.16].map((z) => (
        <mesh key={z} position={[0, 0.46, z]}>
          <boxGeometry args={[1.6, 0.06, 0.13]} />
          <meshStandardMaterial color="#8a5a34" roughness={0.85} />
        </mesh>
      ))}
      {[0.62, 0.78].map((y) => (
        <mesh key={y} position={[0, y, -0.22]}>
          <boxGeometry args={[1.6, 0.11, 0.05]} />
          <meshStandardMaterial color="#8a5a34" roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * A tree, from Kenney's CC0 nature kit. `kind` indexes the catalogue, so the
 * canopy mixes species instead of repeating one shape.
 */
function Tree({ kind, height }: { kind: number; height: number }) {
  const model = TREES[kind % TREES.length] ?? TREES[0]!;
  // 76 trees in one clearing: they read as a canopy without each one also
  // being drawn into the shadow map.
  const object = useModel(model.url, { castShadow: false });
  const { scale } = fitToHeight(model, height);

  return (
    <group scale={scale}>
      <primitive object={object} />
    </group>
  );
}

/**
 * Walkers that drift along a circular path. Each has its own radius, speed and
 * starting angle; couples share a path a fixed angle apart so they stay
 * together.
 */
function Walkers({
  people,
  reducedMotion,
}: {
  people: {
    radius: number;
    speed: number;
    phase: number;
    shirt: string;
    trousers: string;
    skin: string;
    height: number;
  }[];
  reducedMotion: boolean;
}) {
  const group = useRef<THREE.Group>(null);

  useFrame((frame) => {
    const node = group.current;
    if (!node) return;
    const time = reducedMotion ? 0 : frame.clock.elapsedTime;
    node.children.forEach((child, i) => {
      const p = people[i];
      if (!p) return;
      const a = p.phase + time * p.speed;
      child.position.set(Math.cos(a) * p.radius, 0, Math.sin(a) * p.radius * 0.8);
      // Face the direction of travel.
      child.rotation.y = -a + Math.PI / 2;
    });
  });

  return (
    <group ref={group}>
      {people.map((p, i) => (
        <group key={i}>
          <Person shirt={p.shirt} trousers={p.trousers} skin={p.skin} height={p.height} />
        </group>
      ))}
    </group>
  );
}

/** Cubbon Park: canopy, paths, benches, crowd. */
export function CubbonPark({ reducedMotion = false }: { reducedMotion?: boolean }) {
  const plan = useMemo(() => {
    let seed = 5150;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };

    const RADIUS = 7.4;

    // --- Canopy: dense, three species, kept off the paths ---
    const trees = Array.from({ length: 76 }, () => {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * RADIUS;
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r * 0.82,
        kind: Math.floor(rand() * 3),
        // Real height in world units, so the canopy varies by size not by a
        // multiplier on differently-sized models.
        height: 3.2 + rand() * 3.4,
      };
    });

    // --- Benches, set back from the path edge and facing in ---
    const benches = Array.from({ length: 14 }, () => {
      const a = rand() * Math.PI * 2;
      const r = 2.4 + rand() * 4;
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r * 0.8,
        heading: -a + Math.PI / 2 + (rand() - 0.5) * 0.5,
        // Most benches have someone on them.
        occupants: rand() > 0.35 ? 1 + Math.floor(rand() * 2) : 0,
      };
    });

    // --- Walkers, including couples sharing a path ---
    const walkers: {
      radius: number;
      speed: number;
      phase: number;
      shirt: string;
      trousers: string;
      skin: string;
      height: number;
    }[] = [];
    for (let i = 0; i < 13; i += 1) {
      const radius = 2.2 + rand() * 4.6;
      const speed = (rand() > 0.5 ? 1 : -1) * (0.07 + rand() * 0.09);
      const phase = rand() * Math.PI * 2;
      const couple = rand() > 0.45;
      walkers.push({
        radius,
        speed,
        phase,
        shirt: pick(SHIRTS, rand()),
        trousers: pick(TROUSERS, rand()),
        skin: pick(SKIN, rand()),
        height: 0.95 + rand() * 0.12,
      });
      if (couple) {
        // Walking alongside: same path, a small angle behind.
        walkers.push({
          radius: radius + 0.42,
          speed,
          phase: phase - 0.035,
          shirt: pick(SHIRTS, rand()),
          trousers: pick(TROUSERS, rand()),
          skin: pick(SKIN, rand()),
          height: 0.93 + rand() * 0.12,
        });
      }
    }

    // --- Dogs, mostly near a walker's path ---
    const dogs = Array.from({ length: 7 }, () => {
      const a = rand() * Math.PI * 2;
      const r = 2 + rand() * 4.6;
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r * 0.8,
        heading: rand() * Math.PI * 2,
        coat: pick(["#b58b53", "#3a3630", "#d8cdbc", "#8a6a48"], rand()),
      };
    });

    // --- Seated people, placed on the benches ---
    const sitters: {
      x: number;
      z: number;
      heading: number;
      shirt: string;
      trousers: string;
      skin: string;
    }[] = [];
    for (const bench of benches) {
      for (let k = 0; k < bench.occupants; k += 1) {
        sitters.push({
          x: bench.x + Math.cos(bench.heading) * (k === 0 ? -0.34 : 0.34),
          z: bench.z - Math.sin(bench.heading) * (k === 0 ? -0.34 : 0.34),
          heading: bench.heading,
          shirt: pick(SHIRTS, rand()),
          trousers: pick(TROUSERS, rand()),
          skin: pick(SKIN, rand()),
        });
      }
    }

    return { trees, benches, walkers, dogs, sitters, RADIUS };
  }, []);

  return (
    <group>
      {/* Lawn */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} scale={[1, 0.82, 1]}>
        <circleGeometry args={[plan.RADIUS + 1.2, 48]} />
        <meshStandardMaterial color="#5f8a46" roughness={0.95} />
      </mesh>

      {/* Two crossing paths, in park gravel */}
      {[0.4, -1.0].map((rot) => (
        <mesh key={rot} rotation={[-Math.PI / 2, 0, rot]} position={[0, 0.05, 0]}>
          <planeGeometry args={[(plan.RADIUS + 1) * 2, 1.1]} />
          <meshStandardMaterial color="#b9a888" roughness={0.95} />
        </mesh>
      ))}
      {/* Circular path the walkers follow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.045, 0]} scale={[1, 0.8, 1]}>
        <ringGeometry args={[4.2, 5.1, 56]} />
        <meshStandardMaterial color="#b9a888" roughness={0.95} side={THREE.DoubleSide} />
      </mesh>

      {plan.trees.map((t, i) => (
        <group key={`t${i}`} position={[t.x, 0, t.z]}>
          <Tree kind={t.kind} height={t.height} />
        </group>
      ))}

      {plan.benches.map((b, i) => (
        <group key={`b${i}`} position={[b.x, 0, b.z]} rotation={[0, b.heading, 0]}>
          <Bench />
        </group>
      ))}

      {plan.sitters.map((p, i) => (
        <group key={`s${i}`} position={[p.x, 0.42, p.z]} rotation={[0, p.heading, 0]}>
          <Person shirt={p.shirt} trousers={p.trousers} skin={p.skin} seated />
        </group>
      ))}

      {plan.dogs.map((d, i) => (
        <group key={`d${i}`} position={[d.x, 0, d.z]} rotation={[0, d.heading, 0]}>
          <Dog coat={d.coat} />
        </group>
      ))}

      <Walkers people={plan.walkers} reducedMotion={reducedMotion} />
    </group>
  );
}
