/**
 * What each corridor is known for, standing on the map where it really is.
 *
 * The markers used to be identical columns, which told you a corridor existed
 * but nothing about it. These are the things people actually picture: the
 * Hebbal flyover's stacked loops, the Electronic City elevated expressway, the
 * ITPL towers at Whitefield, the metro viaduct on M.G. Road.
 *
 * Drawn in the same language as the rest of the map — dark bodies with bright
 * edges, tinted by that corridor's measured congestion — so they read as part
 * of a data map rather than as models dropped onto one.
 */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

import { CORRIDORS, congestionColour, project, type AreaStats } from "./city-data";

/** Dark body for every structure; the edges carry the colour. */
function Body({
  args,
  position,
  rotation,
}: {
  args: [number, number, number];
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  return (
    <mesh position={position} rotation={rotation ?? [0, 0, 0]}>
      <boxGeometry args={args} />
      <meshBasicMaterial color="#0d1b2a" transparent opacity={0.85} toneMapped={false} />
    </mesh>
  );
}

/** Bright outline, in the corridor's congestion colour. */
function Edges({
  args,
  position,
  rotation,
  colour,
}: {
  args: [number, number, number];
  position: [number, number, number];
  rotation?: [number, number, number];
  colour: string;
}) {
  const geometry = useMemo(() => new THREE.BoxGeometry(...args), [args]);
  const edges = useMemo(() => new THREE.EdgesGeometry(geometry), [geometry]);
  return (
    <lineSegments geometry={edges} position={position} rotation={rotation ?? [0, 0, 0]}>
      <lineBasicMaterial color={colour} toneMapped={false} transparent opacity={0.95} />
    </lineSegments>
  );
}

/** A box drawn as dark body plus bright outline — the base unit here. */
function Block(props: {
  args: [number, number, number];
  position: [number, number, number];
  rotation?: [number, number, number];
  colour: string;
}) {
  const { colour, ...rest } = props;
  return (
    <>
      <Body {...rest} />
      <Edges {...rest} colour={colour} />
    </>
  );
}

/** Hebbal: stacked flyover loops over a junction. */
function Flyover({ colour }: { colour: string }) {
  return (
    <group>
      {/* Two curved decks at different heights, the signature of the place. */}
      {[
        { r: 5.5, y: 3.2, arc: 1.7, rot: 0.3 },
        { r: 8, y: 6, arc: 1.3, rot: 2.4 },
      ].map((loop) => (
        <mesh key={loop.y} position={[0, loop.y, 0]} rotation={[-Math.PI / 2, 0, loop.rot]}>
          <torusGeometry args={[loop.r, 0.22, 8, 40, loop.arc * Math.PI]} />
          <meshBasicMaterial color={colour} toneMapped={false} />
        </mesh>
      ))}
      {/* Piers holding them up */}
      {[-5, 0, 5].map((x) => (
        <Block key={x} args={[0.7, 6, 0.7]} position={[x, 3, 0]} colour={colour} />
      ))}
    </group>
  );
}

/** Electronic City: the elevated expressway on its piers. */
function Expressway({ colour }: { colour: string }) {
  return (
    <group>
      {/* Deck running through */}
      <mesh position={[0, 5.4, 0]}>
        <boxGeometry args={[2.6, 0.5, 26]} />
        <meshBasicMaterial color={colour} toneMapped={false} transparent opacity={0.9} />
      </mesh>
      {[-10, -5, 0, 5, 10].map((z) => (
        <group key={z}>
          <Block args={[1, 5.2, 1]} position={[0, 2.6, z]} colour={colour} />
          {/* Pier head spreading to the deck */}
          <Block args={[2.8, 0.5, 1.2]} position={[0, 5.1, z]} colour={colour} />
        </group>
      ))}
    </group>
  );
}

/** Whitefield: the ITPL tech park towers. */
function TechTowers({ colour }: { colour: string }) {
  const towers = useMemo(
    () => [
      { x: -4, h: 13, w: 3 },
      { x: 0, h: 18, w: 3.4 },
      { x: 4.2, h: 11, w: 2.8 },
    ],
    [],
  );
  return (
    <group>
      {towers.map((t) => (
        <group key={t.x}>
          <Block args={[t.w, t.h, t.w]} position={[t.x, t.h / 2, 0]} colour={colour} />
          {/* Floor bands, so they read as office towers */}
          {Array.from({ length: Math.floor(t.h / 3) }, (_, i) => 2 + i * 3).map((y) => (
            <mesh key={y} position={[t.x, y, t.w / 2 + 0.02]}>
              <boxGeometry args={[t.w * 0.8, 0.12, 0.02]} />
              <meshBasicMaterial color={colour} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** M.G. Road: the metro viaduct and a station box above the street. */
function MetroViaduct({ colour }: { colour: string }) {
  return (
    <group>
      {/* Viaduct */}
      <mesh position={[0, 6, 0]}>
        <boxGeometry args={[1.8, 0.6, 28]} />
        <meshBasicMaterial color={colour} toneMapped={false} transparent opacity={0.9} />
      </mesh>
      {[-11, -6, 6, 11].map((z) => (
        <Block key={z} args={[0.9, 5.8, 0.9]} position={[0, 2.9, z]} colour={colour} />
      ))}
      {/* Station, straddling the viaduct */}
      <Block args={[5.5, 3.4, 11]} position={[0, 8.2, 0]} colour={colour} />
      {/* Roof line */}
      <mesh position={[0, 10, 0]}>
        <boxGeometry args={[6.2, 0.2, 12]} />
        <meshBasicMaterial color={colour} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Indiranagar: 100 Feet Road, a lit retail strip under the metro line. */
function HighStreet({ colour }: { colour: string }) {
  return (
    <group>
      {Array.from({ length: 7 }, (_, i) => (i - 3) * 3.4).map((z) =>
        [-3.6, 3.6].map((x) => (
          <Block
            key={`${z}:${x}`}
            args={[2.4, 4 + ((z + 10) % 5), 2.4]}
            position={[x, (4 + ((z + 10) % 5)) / 2, z]}
            colour={colour}
          />
        )),
      )}
      {/* The street between them */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.25, 0]}>
        <planeGeometry args={[4.4, 24]} />
        <meshBasicMaterial color={colour} toneMapped={false} transparent opacity={0.35} />
      </mesh>
    </group>
  );
}

/** Koramangala: a dense block of mid-rise, no single monument. */
function MidRise({ colour }: { colour: string }) {
  const blocks = useMemo(() => {
    let seed = 991;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    return Array.from({ length: 11 }, () => {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 6.5;
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        w: 1.8 + rand() * 1.6,
        h: 4 + rand() * 9,
      };
    });
  }, []);
  return (
    <group>
      {blocks.map((b, i) => (
        <Block key={i} args={[b.w, b.h, b.w]} position={[b.x, b.h / 2, b.z]} colour={colour} />
      ))}
    </group>
  );
}

/** Jayanagar: South End Circle — a roundabout with radiating roads. */
function Circle({ colour }: { colour: string }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.4, 0]}>
        <ringGeometry args={[3.4, 4.2, 48]} />
        <meshBasicMaterial
          color={colour}
          toneMapped={false}
          side={THREE.DoubleSide}
          transparent
          opacity={0.9}
        />
      </mesh>
      {/* Radiating arms */}
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * 8, 0.4, Math.sin(a) * 8]}
            rotation={[-Math.PI / 2, 0, -a]}
          >
            <planeGeometry args={[9, 1.1]} />
            <meshBasicMaterial color={colour} toneMapped={false} transparent opacity={0.5} />
          </mesh>
        );
      })}
      {/* A low bandstand in the middle */}
      <mesh position={[0, 1, 0]}>
        <cylinderGeometry args={[1.8, 2.1, 2, 12]} />
        <meshBasicMaterial color="#0d1b2a" toneMapped={false} />
      </mesh>
      <mesh position={[0, 2.1, 0]}>
        <cylinderGeometry args={[2.3, 2.3, 0.18, 12]} />
        <meshBasicMaterial color={colour} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Yeshwanthpur: the railway station, platform canopies and tracks. */
function Station({ colour }: { colour: string }) {
  return (
    <group>
      {/* Station building */}
      <Block args={[12, 5, 4]} position={[0, 2.5, -5]} colour={colour} />
      {/* Platform canopies */}
      {[0, 3.2].map((z) => (
        <group key={z}>
          <mesh position={[0, 3.4, z]}>
            <boxGeometry args={[16, 0.18, 2.6]} />
            <meshBasicMaterial color={colour} toneMapped={false} transparent opacity={0.85} />
          </mesh>
          {[-6, 0, 6].map((x) => (
            <Block key={x} args={[0.3, 3.3, 0.3]} position={[x, 1.65, z]} colour={colour} />
          ))}
        </group>
      ))}
      {/* Tracks */}
      {[1.2, 2, 4.4, 5.2].map((z) => (
        <mesh key={z} position={[0, 0.3, z]}>
          <boxGeometry args={[20, 0.08, 0.14]} />
          <meshBasicMaterial color={colour} toneMapped={false} transparent opacity={0.6} />
        </mesh>
      ))}
    </group>
  );
}

/** Which structure stands at which corridor. */
const STRUCTURES: Record<string, (props: { colour: string }) => React.ReactElement> = {
  hebbal: Flyover,
  "electronic-city": Expressway,
  whitefield: TechTowers,
  "mg-road": MetroViaduct,
  indiranagar: HighStreet,
  koramangala: MidRise,
  jayanagar: Circle,
  yeshwanthpur: Station,
};

export function CorridorLandmarks({
  stats,
  active,
  reducedMotion,
}: {
  stats: Map<string, AreaStats>;
  active: number;
  reducedMotion: boolean;
}) {
  const group = useRef<THREE.Group>(null);

  const placed = useMemo(
    () =>
      CORRIDORS.map((corridor) => {
        const [x, z] = project(corridor.lat, corridor.lon);
        const stat = stats.get(corridor.slug);
        const pct = stat?.avg_congestion_pct ?? 0;
        return {
          slug: corridor.slug,
          x,
          z,
          colour: congestionColour(pct),
          Structure: STRUCTURES[corridor.slug] ?? MidRise,
        };
      }),
    [stats],
  );

  // The corridor being read gets a brighter ground ring.
  useFrame((frame) => {
    const node = group.current;
    if (!node || reducedMotion) return;
    const t = frame.clock.elapsedTime;
    node.children.forEach((child, i) => {
      const ring = child.children[child.children.length - 1];
      if (!ring) return;
      // Panel 0 is the opening screen, so corridor i is panel i + 1.
      const on = i === active - 1;
      ring.scale.setScalar(on ? 1 + Math.sin(t * 2.2) * 0.1 : 1);
      const material = (ring as THREE.Mesh).material as THREE.MeshBasicMaterial;
      material.opacity = on ? 0.6 : 0.18;
    });
  });

  return (
    <group ref={group}>
      {placed.map(({ slug, x, z, colour, Structure }) => (
        <group key={slug} position={[x, 0, z]}>
          <Structure colour={colour} />
          {/* Ground ring: locates the corridor even from the opening altitude. */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.15, 0]}>
            <ringGeometry args={[10, 11.4, 56]} />
            <meshBasicMaterial
              color={colour}
              transparent
              opacity={0.18}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
