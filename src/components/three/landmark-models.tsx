/**
 * Stylised landmark models for the scroll tour.
 *
 * These are silhouettes, not replicas — enough geometry to be recognisable at
 * the camera distances the tour uses, cheap enough to sit in the same scene as
 * the traffic simulation. Each one is emissive in the signal palette so it
 * reads as part of the same system as the roads rather than pasted on.
 */
import { useMemo } from "react";
import * as THREE from "three";

import type { LandmarkKind } from "./landmarks";
import { CubbonPark } from "./park-life";

const STONE = "#c4b9a6";
const STONE_LIT = "#d8cfbf";
const GREEN = "#00b57d";
const AMBER = "#e8921a";

/** Vidhana Soudha: wide colonnaded base, stepped wings, central dome. */
function Soudha() {
  const columns = useMemo(() => Array.from({ length: 9 }, (_, i) => (i - 4) * 0.82), []);
  return (
    <group>
      {/* Plinth and main block */}
      <mesh position={[0, 0.3, 0]}>
        <boxGeometry args={[9.5, 0.6, 5]} />
        <meshStandardMaterial color={STONE} roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.4, 0]}>
        <boxGeometry args={[8, 1.6, 4]} />
        <meshStandardMaterial color={STONE_LIT} roughness={0.65} />
      </mesh>
      {/* Portico columns across the front */}
      {columns.map((x) => (
        <mesh key={x} position={[x, 1.5, 2.1]}>
          <cylinderGeometry args={[0.16, 0.16, 1.9, 8]} />
          <meshStandardMaterial color="#b3a794" roughness={0.6} />
        </mesh>
      ))}
      {/* Pediment over the portico */}
      <mesh position={[0, 2.55, 2.1]}>
        <boxGeometry args={[7.6, 0.34, 0.8]} />
        <meshStandardMaterial color={STONE_LIT} roughness={0.6} />
      </mesh>
      {/* Side wings, stepped down */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 4.4, 1, 0]}>
          <boxGeometry args={[1.6, 1.3, 3.4]} />
          <meshStandardMaterial color={STONE} roughness={0.7} />
        </mesh>
      ))}
      {/* Drum and dome */}
      <mesh position={[0, 2.7, 0]}>
        <cylinderGeometry args={[1.5, 1.7, 1, 16]} />
        <meshStandardMaterial color={STONE_LIT} roughness={0.6} />
      </mesh>
      <mesh position={[0, 3.5, 0]}>
        <sphereGeometry args={[1.45, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#9aa7b4" roughness={0.45} metalness={0.4} />
      </mesh>
      {/* Finial — the one bright point, so the dome catches bloom */}
      <mesh position={[0, 5.1, 0]}>
        <coneGeometry args={[0.2, 0.7, 8]} />
        <meshBasicMaterial color={AMBER} toneMapped={false} />
      </mesh>
      {/* Uplighting along the facade */}
      <mesh position={[0, 0.66, 2.6]}>
        <boxGeometry args={[8.2, 0.05, 0.05]} />
        <meshBasicMaterial color={AMBER} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Bangalore Palace: Tudor revival — turrets, battlements, pitched roofs. */
function Palace() {
  return (
    <group>
      <mesh position={[0, 0.9, 0]}>
        <boxGeometry args={[6.5, 1.8, 4]} />
        <meshStandardMaterial color={STONE} roughness={0.72} />
      </mesh>
      {/* Battlemented parapet */}
      {Array.from({ length: 13 }, (_, i) => (i - 6) * 0.5).map((x) => (
        <mesh key={x} position={[x, 1.95, 1.95]}>
          <boxGeometry args={[0.28, 0.3, 0.2]} />
          <meshStandardMaterial color={STONE_LIT} roughness={0.7} />
        </mesh>
      ))}
      {/* Corner turrets with conical caps */}
      {(
        [
          [-3, -1.7],
          [3, -1.7],
          [-3, 1.7],
          [3, 1.7],
        ] as const
      ).map(([x, z]) => (
        <group key={`${x}:${z}`} position={[x, 0, z]}>
          <mesh position={[0, 1.4, 0]}>
            <cylinderGeometry args={[0.62, 0.68, 2.8, 10]} />
            <meshStandardMaterial color={STONE_LIT} roughness={0.68} />
          </mesh>
          <mesh position={[0, 3.2, 0]}>
            <coneGeometry args={[0.78, 1.3, 10]} />
            <meshStandardMaterial color="#7c4a3a" roughness={0.6} />
          </mesh>
        </group>
      ))}
      {/* Central pitched roof and gable */}
      <mesh position={[0, 2.5, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[2.6, 1.7, 4]} />
        <meshStandardMaterial color="#7c4a3a" roughness={0.6} />
      </mesh>
      {/* Lit windows along the front */}
      {Array.from({ length: 7 }, (_, i) => (i - 3) * 0.85).map((x) => (
        <mesh key={x} position={[x, 1, 2.02]}>
          <boxGeometry args={[0.3, 0.5, 0.04]} />
          <meshBasicMaterial color={AMBER} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Cubbon Park / Lalbagh: a green canopy, with lit paths cutting through. */
function Park() {
  const trees = useMemo(() => {
    // Deterministic scatter so the canopy is stable across renders.
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    return Array.from({ length: 46 }, () => {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 5.6;
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r * 0.75,
        scale: 0.6 + rand() * 0.9,
        hue: rand(),
      };
    });
  }, []);

  return (
    <group>
      {/* Ground pad, darker and greener than the city around it */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <circleGeometry args={[6.2, 40]} />
        <meshStandardMaterial color="#6f8a53" roughness={0.9} />
      </mesh>
      {trees.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]} scale={t.scale}>
          <mesh position={[0, 0.3, 0]}>
            <cylinderGeometry args={[0.07, 0.09, 0.6, 6]} />
            <meshStandardMaterial color="#5b4632" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.95, 0]}>
            <sphereGeometry args={[0.55, 10, 8]} />
            <meshStandardMaterial color={t.hue > 0.5 ? "#3f7d46" : "#356b3c"} roughness={0.85} />
          </mesh>
        </group>
      ))}
      {/* Two lit footpaths, faint green — the park's only emissive element */}
      {[0.5, -0.9].map((rot) => (
        <mesh key={rot} rotation={[-Math.PI / 2, 0, rot]} position={[0, 0.06, 0]}>
          <planeGeometry args={[11.5, 0.12]} />
          <meshBasicMaterial color={GREEN} toneMapped={false} opacity={0.5} transparent />
        </mesh>
      ))}
    </group>
  );
}

/** MG Road / Church Street: a lit retail strip with signage and awnings. */
function HighStreet() {
  const units = useMemo(() => Array.from({ length: 11 }, (_, i) => (i - 5) * 1.5), []);
  return (
    <group>
      {/* Street surface, brighter than the surrounding asphalt */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <planeGeometry args={[17, 3.2]} />
        <meshStandardMaterial color="#575b61" roughness={0.6} />
      </mesh>
      {/* Shopfronts down both sides */}
      {units.map((x) =>
        [-1, 1].map((side) => (
          <group key={`${x}:${side}`} position={[x, 0, side * 2.6]}>
            <mesh position={[0, 1.1, 0]}>
              <boxGeometry args={[1.25, 2.2, 1.6]} />
              <meshStandardMaterial color={STONE} roughness={0.72} />
            </mesh>
            {/* Lit shopfront, facing the street */}
            <mesh position={[0, 0.55, side * -0.82]}>
              <boxGeometry args={[1.05, 0.7, 0.04]} />
              <meshBasicMaterial color={x % 3 === 0 ? GREEN : AMBER} toneMapped={false} />
            </mesh>
            {/* Signage band above it */}
            <mesh position={[0, 1.6, side * -0.82]}>
              <boxGeometry args={[1.1, 0.16, 0.04]} />
              <meshBasicMaterial color={x % 2 === 0 ? AMBER : GREEN} toneMapped={false} />
            </mesh>
          </group>
        )),
      )}
      {/* String lights over the street — the Church Street signature */}
      {[-1.1, 0, 1.1].map((z) => (
        <mesh key={z} position={[0, 2.5, z]}>
          <boxGeometry args={[16.4, 0.04, 0.04]} />
          <meshBasicMaterial color={AMBER} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Koramangala: dense mid-rise blocks, lit windows, no monument. */
function District() {
  const blocks = useMemo(() => {
    let seed = 99;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    return Array.from({ length: 26 }, () => {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 6;
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        w: 0.9 + rand() * 1.1,
        d: 0.9 + rand() * 1.1,
        h: 1.6 + rand() * 4.4,
        lit: rand(),
      };
    });
  }, []);

  return (
    <group>
      {blocks.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]}>
          <mesh position={[0, b.h / 2, 0]}>
            <boxGeometry args={[b.w, b.h, b.d]} />
            <meshStandardMaterial
              color={b.lit > 0.6 ? STONE_LIT : STONE}
              roughness={0.62}
              metalness={0.28}
            />
          </mesh>
          {/* A lit band partway up, standing in for office floors */}
          <mesh position={[0, b.h * 0.62, b.d / 2 + 0.01]}>
            <boxGeometry args={[b.w * 0.72, 0.12, 0.03]} />
            <meshBasicMaterial color={b.lit > 0.45 ? GREEN : AMBER} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Temple: a stepped gopuram over a small pillared mandapa. */
function Temple() {
  // Diminishing tiers, the defining shape of a South Indian gopuram.
  const tiers = useMemo(
    () => Array.from({ length: 6 }, (_, i) => ({ y: 1.6 + i * 0.95, w: 4.4 - i * 0.6 })),
    [],
  );
  return (
    <group>
      {/* Plinth */}
      <mesh position={[0, 0.4, 0]}>
        <boxGeometry args={[9, 0.8, 7]} />
        <meshStandardMaterial color={STONE} roughness={0.78} />
      </mesh>
      {/* Mandapa: pillared hall in front */}
      <mesh position={[0, 1.2, 2.6]}>
        <boxGeometry args={[6.4, 0.9, 2.6]} />
        <meshStandardMaterial color={STONE_LIT} roughness={0.7} />
      </mesh>
      {Array.from({ length: 7 }, (_, i) => (i - 3) * 0.95).map((x) => (
        <mesh key={x} position={[x, 2.2, 3.7]}>
          <cylinderGeometry args={[0.17, 0.19, 1.1, 8]} />
          <meshStandardMaterial color="#b3a794" roughness={0.6} />
        </mesh>
      ))}
      {/* Gopuram tiers */}
      {tiers.map((t) => (
        <mesh key={t.y} position={[0, t.y, 0]}>
          <boxGeometry args={[t.w, 0.85, t.w * 0.72]} />
          <meshStandardMaterial color={STONE_LIT} roughness={0.68} />
        </mesh>
      ))}
      {/* Kalasha finial, the one bright point */}
      <mesh position={[0, 7.6, 0]}>
        <sphereGeometry args={[0.42, 12, 10]} />
        <meshBasicMaterial color={AMBER} toneMapped={false} />
      </mesh>
      {/* Lamp line along the plinth */}
      <mesh position={[0, 0.86, 3.6]}>
        <boxGeometry args={[8.6, 0.06, 0.06]} />
        <meshBasicMaterial color={AMBER} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** UB City: glass towers, lit floor bands. */
function Mall() {
  const towers = useMemo(
    () => [
      { x: -2.4, h: 9.5, w: 2.4 },
      { x: 0.9, h: 12.5, w: 2.8 },
      { x: 3.9, h: 8, w: 2.2 },
    ],
    [],
  );
  return (
    <group>
      <mesh position={[0, 0.3, 0]}>
        <boxGeometry args={[11, 0.6, 7]} />
        <meshStandardMaterial color={STONE} roughness={0.75} />
      </mesh>
      {towers.map((t) => (
        <group key={t.x} position={[t.x, 0, 0]}>
          <mesh position={[0, t.h / 2 + 0.6, 0]}>
            <boxGeometry args={[t.w, t.h, 3.4]} />
            <meshStandardMaterial color="#8fb6cd" roughness={0.22} metalness={0.72} />
          </mesh>
          {/* Lit floor bands — the glass-tower signature */}
          {Array.from({ length: Math.floor(t.h / 1.4) }, (_, i) => 1.4 + i * 1.4).map((y) => (
            <mesh key={y} position={[0, y, 1.72]}>
              <boxGeometry args={[t.w * 0.84, 0.1, 0.03]} />
              <meshBasicMaterial color={AMBER} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Whitefield / ITPL: a low campus with mid-rise glass blocks behind. */
function TechPark() {
  const blocks = useMemo(
    () => [
      { x: -5.5, z: -2, h: 6.5, w: 3 },
      { x: -1.5, z: -3, h: 9, w: 3.4 },
      { x: 2.8, z: -2.2, h: 7.5, w: 3 },
      { x: 6.6, z: -1.6, h: 5.5, w: 2.6 },
    ],
    [],
  );
  return (
    <group>
      {/* Campus podium */}
      <mesh position={[0, 0.5, 2.4]}>
        <boxGeometry args={[18, 1, 5]} />
        <meshStandardMaterial color={STONE} roughness={0.7} />
      </mesh>
      {/* Glazed frontage along the podium */}
      <mesh position={[0, 1.05, 4.92]}>
        <boxGeometry args={[17, 0.12, 0.04]} />
        <meshBasicMaterial color={GREEN} toneMapped={false} />
      </mesh>
      {blocks.map((b) => (
        <group key={b.x} position={[b.x, 0, b.z]}>
          <mesh position={[0, b.h / 2, 0]}>
            <boxGeometry args={[b.w, b.h, 3]} />
            <meshStandardMaterial color="#86aec7" roughness={0.25} metalness={0.68} />
          </mesh>
          {Array.from({ length: Math.floor(b.h / 1.6) }, (_, i) => 1.2 + i * 1.6).map((y) => (
            <mesh key={y} position={[0, y, 1.52]}>
              <boxGeometry args={[b.w * 0.8, 0.12, 0.03]} />
              <meshBasicMaterial color={y % 3 < 1.6 ? GREEN : AMBER} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

const MODELS: Record<LandmarkKind, (props: { reducedMotion: boolean }) => React.ReactElement> = {
  soudha: Soudha,
  palace: Palace,
  park: Park,
  highstreet: HighStreet,
  district: District,
  temple: Temple,
  mall: Mall,
  techpark: TechPark,
  citypark: CubbonPark,
};

/** Where a landmark ends up once it has been moved clear of the road. */
export type LandmarkPlacement = {
  id: string;
  kind: LandmarkKind;
  position: [number, number, number];
  /** Yaw, so the landmark faces the carriageway. */
  heading: number;
};

/**
 * Places every landmark on its own platform, beside the road.
 *
 * Placement comes from the caller rather than from the landmark's own x/z,
 * because the route curve is built *through* those coordinates — drawing the
 * models there too would run the carriageway straight through the middle of
 * Vidhana Soudha. The scene offsets each one clear of the kerb and passes the
 * result in here.
 */
export function Landmarks({
  placements,
  active,
  reducedMotion = false,
}: {
  placements: LandmarkPlacement[];
  active: number;
  reducedMotion?: boolean;
}) {
  return (
    <>
      {placements.map((placement, i) => {
        const Model = MODELS[placement.kind];
        const isActive = i === active;
        return (
          <group
            key={placement.id}
            position={placement.position}
            rotation={[0, placement.heading, 0]}
            scale={1.25}
          >
            <Model reducedMotion={reducedMotion} />
            {/* Platform the landmark stands on. */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
              <circleGeometry args={[8, 48]} />
              <meshStandardMaterial color="#b8b0a2" roughness={0.9} />
            </mesh>
            {/* Arrival ring, brightening for the stop the rider is at. */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
              <ringGeometry args={[8, 8.5, 64]} />
              <meshBasicMaterial
                color={isActive ? GREEN : "#8a8577"}
                toneMapped={false}
                transparent
                opacity={isActive ? 0.95 : 0.3}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        );
      })}
    </>
  );
}
