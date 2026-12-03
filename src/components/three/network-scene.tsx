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
  congestionAt,
  congestionColour,
  measurementConfidence,
  project,
  type AreaStats,
  type RoadNetwork,
} from "./city-data";
import { CorridorLandmarks } from "./corridor-landmarks";
import { TrafficFlow } from "./traffic-flow";

const GROUND = "#050806";
// Sea green, dark: the network sits quietly until congestion colours it.
const ROAD_BASE = "#1d5c45";

/* ------------------------------------------------------------------ *
 * The road network
 * ------------------------------------------------------------------ */

/**
 * The whole network, every segment coloured by traffic.
 *
 * Previously the network was drawn dim and only eight small patches around
 * the corridor centres were coloured, so the map read as empty. Now every
 * segment takes an interpolated congestion value, which is what makes the
 * city legible as traffic rather than as a wire drawing.
 *
 * 3,248 ways would be 3,248 draw calls as individual lines. Flattened into a
 * single LineSegments geometry it is one, which is what makes a network this
 * size affordable at all.
 */
function RoadNetworkLines({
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
    const unmeasured = new THREE.Color(ROAD_BASE);

    const centres = CORRIDORS.map((c) => {
      const [x, z] = project(c.lat, c.lon);
      const stat = stats.get(c.slug);
      return stat ? { x, z, pct: stat.avg_congestion_pct } : null;
    }).filter((c): c is { x: number; z: number; pct: number } => c !== null);

    for (const way of network.ways) {
      // Bigger roads read brighter, so the shape of the city comes through.
      const lift = way.r === 3 ? 1.35 : way.r === 2 ? 1.1 : 0.82;

      for (let i = 0; i + 3 < way.c.length; i += 2) {
        const [ax, az] = project(way.c[i]!, way.c[i + 1]!);
        const [bx, bz] = project(way.c[i + 2]!, way.c[i + 3]!);
        const mx = (ax + bx) / 2;
        const mz = (az + bz) / 2;

        const pct = centres.length ? congestionAt(mx, mz, centres) : null;
        if (pct === null) {
          colour.copy(unmeasured).multiplyScalar(lift);
        } else {
          // Fade toward the unmeasured colour far from any corridor, rather
          // than claiming the same confidence everywhere.
          const confidence = measurementConfidence(mx, mz, centres);
          colour
            .set(congestionColour(pct))
            .lerp(unmeasured, 1 - confidence)
            .multiplyScalar(lift * (0.55 + confidence * 0.85));
        }

        positions.push(ax, 0, az, bx, 0, bz);
        colours.push(colour.r, colour.g, colour.b, colour.r, colour.g, colour.b);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
    return geo;
  }, [network, stats]);

  useLayoutEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial vertexColors transparent opacity={0.95} toneMapped={false} />
    </lineSegments>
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

      <RoadNetworkLines network={network} stats={stats} />
      {/* What each area is actually known for, where it actually is. */}
      <CorridorLandmarks stats={stats} active={active} reducedMotion={reducedMotion} />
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
