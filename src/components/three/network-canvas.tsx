/**
 * The WebGL canvas for the data map.
 *
 * Split out so three.js is only ever pulled in by a client-side dynamic
 * import, never into the SSR bundle or the initial page payload.
 */
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";

import type { AreaStats, RoadNetwork } from "./city-data";
import NetworkScene from "./network-scene";

/**
 * Pixel ratio cap. Phones run a post-processing chain over a retina buffer
 * otherwise, which is the most expensive thing in the scene for the least
 * visible gain.
 */
function maxPixelRatio(): number {
  if (typeof window === "undefined") return 1.75;
  return window.matchMedia("(max-width: 767px)").matches ? 1.25 : 1.75;
}

export default function NetworkCanvas({
  progress,
  network,
  areas,
  active,
  reducedMotion,
}: {
  progress: React.RefObject<number>;
  network: RoadNetwork;
  areas: AreaStats[];
  active: number;
  reducedMotion: boolean;
}) {
  return (
    <Canvas
      dpr={[1, maxPixelRatio()]}
      // The network spans ~260 units and the opening shot sits well back.
      camera={{ position: [0, 210, 190], fov: 42, near: 1, far: 1400 }}
      gl={{
        // SMAA in the post chain does the antialiasing; MSAA as well would
        // pay twice for one result.
        antialias: false,
        powerPreference: "high-performance",
        alpha: false,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.1,
      }}
      style={{ position: "absolute", inset: 0 }}
    >
      <NetworkScene
        progress={progress}
        network={network}
        areas={areas}
        active={active}
        reducedMotion={reducedMotion}
      />
    </Canvas>
  );
}
