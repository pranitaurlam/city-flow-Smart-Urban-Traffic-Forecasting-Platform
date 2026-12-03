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
      dpr={[1, 1.75]}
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
