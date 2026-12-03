/**
 * Bengaluru as a data map.
 *
 * This replaced a simulated city built from game assets. However well lit, a
 * kit-built city reads as a game, and the product is about a real problem — so
 * the geometry here is the real arterial network from OpenStreetMap, and the
 * numbers on it come live from the CityFlow API.
 *
 * Nothing in this scene is invented: 3,248 road ways from OSM, eight corridors
 * at their true coordinates, congestion and speed figures measured from the
 * CityFlow dataset, and traffic that moves at those measured speeds.
 *
 * Imports three.js — client-only.
 */
import { useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, SMAA, Vignette } from "@react-three/postprocessing";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import {
  CORRIDORS,
  congestionColour,
  project,
  type AreaStats,
  type RoadNetwork,
} from "./city-data";
import { TrafficFlow } from "./traffic-flow";

const GROUND = "#070b12";
const ROAD_BASE = "#1b3a57";

/* ------------------------------------------------------------------ *
 * The road network
 * ------------------------------------------------------------------ */

/**
 * Every OSM way as a line segment pair, in one buffer.
 *
 * 3,248 ways would be 3,248 draw calls as individual lines. Flattened into a
 * single LineSegments geometry it is one, which is what makes a network this
 * size affordable at all.
 *
 * Road class drives brightness: motorways and trunk roads read brighter than
 * primaries, so the shape of the city comes through rather than a flat mesh.
 */
function RoadNetworkLines({ network }: { network: RoadNetwork }) {
  const geometry = useMemo(() => {
    const positions: number[] = [];
    const colours: number[] = [];
    const base = new THREE.Color(ROAD_BASE);
    const colour = new THREE.Color();

    for (const way of network.ways) {
      // Brighter for bigger roads: 1 primary, 2 trunk, 3 motorway.
      const lift = way.r === 3 ? 1.9 : way.r === 2 ? 1.35 : 0.85;
      colour.copy(base).multiplyScalar(lift);

      for (let i = 0; i + 3 < way.c.length; i += 2) {
        const [ax, az] = project(way.c[i]!, way.c[i + 1]!);
        const [bx, bz] = project(way.c[i + 2]!, way.c[i + 3]!);
        positions.push(ax, 0, az, bx, 0, bz);
        colours.push(colour.r, colour.g, colour.b, colour.r, colour.g, colour.b);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
    return geo;
  }, [network]);

  useLayoutEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial vertexColors transparent opacity={0.85} toneMapped={false} />
    </lineSegments>
  );
}

/**
 * Roads within reach of a corridor, recoloured by that corridor's congestion.
 *
 * This is the point of the whole scene: the measured figure for a corridor is
 * painted onto the actual roads it was measured on, rather than onto a bar
 * chart sitting beside a map.
 */
function CorridorRoads({
  network,
  stats,
}: {
  network: RoadNetwork;
  stats: Map<string, AreaStats>;
}) {
  const geometry = useMemo(() => {
    const positions: number[] = [];
    const colours: number[] = [];
    const colour = new THREE.Color();

    /** Roads inside this radius of a corridor centre take its colour. */
    const REACH = 13;

    const centres = CORRIDORS.map((c) => {
      const [x, z] = project(c.lat, c.lon);
      const stat = stats.get(c.slug);
      return { x, z, pct: stat?.avg_congestion_pct ?? null };
    }).filter((c) => c.pct !== null);

    if (!centres.length) return null;

    for (const way of network.ways) {
      for (let i = 0; i + 3 < way.c.length; i += 2) {
        const [ax, az] = project(way.c[i]!, way.c[i + 1]!);
        const [bx, bz] = project(way.c[i + 2]!, way.c[i + 3]!);
        const mx = (ax + bx) / 2;
        const mz = (az + bz) / 2;

        // Nearest corridor, if any is close enough to claim this segment.
        let best: (typeof centres)[number] | null = null;
        let bestDistance = REACH;
        for (const c of centres) {
          const d = Math.hypot(c.x - mx, c.z - mz);
          if (d < bestDistance) {
            bestDistance = d;
            best = c;
          }
        }
        if (!best) continue;

        // Fade out toward the edge of the corridor, so it does not end in a
        // hard circle.
        const strength = 1 - bestDistance / REACH;
        colour.set(congestionColour(best.pct ?? 0)).multiplyScalar(0.35 + strength * 0.9);
        positions.push(ax, 0.6, az, bx, 0.6, bz);
        colours.push(colour.r, colour.g, colour.b, colour.r, colour.g, colour.b);
      }
    }

    if (!positions.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
    return geo;
  }, [network, stats]);

  useLayoutEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;

  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial vertexColors transparent opacity={0.95} toneMapped={false} />
    </lineSegments>
  );
}

/* ------------------------------------------------------------------ *
 * Corridor markers
 * ------------------------------------------------------------------ */

/**
 * A column at each corridor, its height the measured congestion.
 *
 * Height encodes the number twice over — as a position on the ground and as a
 * magnitude you can compare across the city at a glance, which a colour alone
 * does not give you.
 */
function CorridorColumns({
  stats,
  active,
  reducedMotion,
}: {
  stats: Map<string, AreaStats>;
  active: number;
  reducedMotion: boolean;
}) {
  const group = useRef<THREE.Group>(null);

  const columns = useMemo(
    () =>
      CORRIDORS.map((corridor) => {
        const [x, z] = project(corridor.lat, corridor.lon);
        const stat = stats.get(corridor.slug);
        const pct = stat?.avg_congestion_pct ?? 0;
        return {
          slug: corridor.slug,
          x,
          z,
          pct,
          height: Math.max(1.5, (pct / 100) * 26),
          colour: congestionColour(pct),
          known: Boolean(stat),
        };
      }),
    [stats],
  );

  // A slow pulse on the corridor the reader is on.
  useFrame((frame) => {
    const node = group.current;
    if (!node || reducedMotion) return;
    const t = frame.clock.elapsedTime;
    node.children.forEach((child, i) => {
      const halo = child.children[2];
      if (!halo) return;
      // Panel 0 is the opening screen, so corridor i is panel i + 1.
      const on = i === active - 1;
      const scale = on ? 1 + Math.sin(t * 2.2) * 0.12 : 1;
      halo.scale.setScalar(scale);
      const material = (halo as THREE.Mesh).material as THREE.MeshBasicMaterial;
      material.opacity = on ? 0.55 : 0.16;
    });
  });

  return (
    <group ref={group}>
      {columns.map((column) => (
        <group key={column.slug} position={[column.x, 0, column.z]}>
          {/* The column itself */}
          <mesh position={[0, column.height / 2, 0]}>
            <cylinderGeometry args={[0.85, 0.85, column.height, 14]} />
            <meshBasicMaterial
              color={column.colour}
              transparent
              opacity={column.known ? 0.6 : 0.18}
              toneMapped={false}
            />
          </mesh>
          {/* Bright cap, so the top of the bar is readable against the city */}
          <mesh position={[0, column.height, 0]}>
            <sphereGeometry args={[1.15, 16, 12]} />
            <meshBasicMaterial color={column.colour} toneMapped={false} />
          </mesh>
          {/* Ground halo, pulsing for the active corridor */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.3, 0]}>
            <ringGeometry args={[3.2, 4.4, 48]} />
            <meshBasicMaterial
              color={column.colour}
              transparent
              opacity={0.16}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Camera
 * ------------------------------------------------------------------ */

/**
 * Scroll moves between corridors; the camera eases from an establishing view
 * of the whole network down to each one in turn.
 */
function MapCamera({
  progress,
  reducedMotion,
}: {
  progress: React.RefObject<number>;
  reducedMotion: boolean;
}) {
  const { camera } = useThree();
  const wantPos = useMemo(() => new THREE.Vector3(), []);
  const wantLook = useMemo(() => new THREE.Vector3(), []);

  const views = useMemo(() => {
    // Index 0 is the whole city; the rest are the corridors in order.
    const all: { pos: THREE.Vector3; look: THREE.Vector3 }[] = [
      {
        pos: new THREE.Vector3(0, 210, 190),
        look: new THREE.Vector3(0, 0, 0),
      },
    ];
    for (const corridor of CORRIDORS) {
      const [x, z] = project(corridor.lat, corridor.lon);
      all.push({
        pos: new THREE.Vector3(x - 26, 34, z + 40),
        look: new THREE.Vector3(x, 6, z),
      });
    }
    return all;
  }, []);

  useFrame((state) => {
    const p = reducedMotion ? 0 : Math.min(1, Math.max(0, progress.current ?? 0));
    const span = views.length - 1;
    const raw = Math.min(span - 1e-4, Math.max(0, p * span));
    const index = Math.floor(raw);
    const local = raw - index;
    const eased = local * local * (3 - 2 * local);

    const from = views[index];
    const to = views[Math.min(span, index + 1)];
    if (!from || !to) return;

    wantPos.copy(from.pos).lerp(to.pos, eased);
    wantLook.copy(from.look).lerp(to.look, eased);

    if (!reducedMotion) {
      // Barely-there drift, so a held position is not perfectly dead.
      const t = state.clock.elapsedTime;
      wantPos.x += Math.sin(t * 0.09) * 1.6;
      wantPos.y += Math.cos(t * 0.07) * 0.9;
    }

    camera.position.lerp(wantPos, reducedMotion ? 1 : 0.055);
    camera.lookAt(wantLook);
  });

  return null;
}

/* ------------------------------------------------------------------ */

export default function NetworkScene({
  progress,
  network,
  areas,
  active,
  reducedMotion = false,
}: {
  progress: React.RefObject<number>;
  network: RoadNetwork;
  areas: AreaStats[];
  active: number;
  reducedMotion?: boolean;
}) {
  const { scene } = useThree();
  const stats = useMemo(() => new Map(areas.map((a) => [a.slug, a])), [areas]);

  useLayoutEffect(() => {
    scene.fog = new THREE.FogExp2(GROUND, 0.0026);
    scene.background = new THREE.Color(GROUND);
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  return (
    <>
      <MapCamera progress={progress} reducedMotion={reducedMotion} />
      <ambientLight intensity={1} />

      {/* Ground: effectively black, so the network is the only thing lit. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.4, 0]}>
        <circleGeometry args={[520, 64]} />
        <meshBasicMaterial color={GROUND} />
      </mesh>

      <RoadNetworkLines network={network} />
      <CorridorRoads network={network} stats={stats} />
      <CorridorColumns stats={stats} active={active} reducedMotion={reducedMotion} />
      {/* The traffic itself, moving at the speeds the dataset measured. */}
      <TrafficFlow network={network} areas={areas} reducedMotion={reducedMotion} />

      <EffectComposer enableNormalPass={false} multisampling={0}>
        <Bloom intensity={1.15} luminanceThreshold={0.12} luminanceSmoothing={0.4} mipmapBlur />
        <Vignette offset={0.26} darkness={0.7} />
        <SMAA />
      </EffectComposer>
    </>
  );
}
