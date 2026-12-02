/**
 * The WebGL canvas. Split from `city-hero.tsx` so that this module — and the
 * ~1MB of three.js behind it — is only ever pulled in by a client-side dynamic
 * import, never into the SSR bundle or the initial page payload.
 */
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";

import TourScene from "./tour-scene";

export default function CityCanvas({
  progress,
  reducedMotion,
  paused,
  onHoldChange,
}: {
  progress: React.RefObject<number>;
  reducedMotion: boolean;
  paused: boolean;
  onHoldChange?: ((holding: boolean, secondsLeft: number) => void) | undefined;
}) {
  return (
    <Canvas
      // Cap DPR: at 3x on a phone this scene is pointlessly expensive, and
      // bloom hides the difference anyway.
      dpr={[1, 1.75]}
      // Soft shadows: the single biggest difference between models that sit in
      // a scene and models that float on top of it.
      shadows={{ type: THREE.PCFSoftShadowMap }}
      frameloop={paused ? "never" : "always"}
      // `far` has to clear the whole map from the opening altitude.
      camera={{ position: [-34, 42, 24], fov: 44, near: 0.1, far: 520 }}
      gl={{
        // MSAA off because the post chain does its own antialiasing (SMAA);
        // leaving both on costs twice for one result.
        antialias: false,
        powerPreference: "high-performance",
        alpha: false,
        // Filmic response: keeps the sky and the signal lamps from clipping to
        // flat white, which is what made the daylight look washed out.
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.05,
      }}
      style={{ position: "absolute", inset: 0 }}
    >
      <TourScene progress={progress} reducedMotion={reducedMotion} onHoldChange={onHoldChange} />
    </Canvas>
  );
}
