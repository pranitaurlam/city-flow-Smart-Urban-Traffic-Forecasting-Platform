/**
 * SSR-safe shell around the 3D city.
 *
 * The server renders only the CSS poster below. On the client we check for
 * WebGL and for `prefers-reduced-motion`, then dynamically import the canvas.
 * If WebGL is missing or the import fails, the poster simply stays — the
 * landing page never depends on three.js having loaded.
 */
import { lazy, Suspense, useEffect, useRef, useState } from "react";

const CityCanvas = lazy(() => import("./city-canvas"));

function hasWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") ?? (canvas.getContext("webgl") as WebGLRenderingContext | null),
    );
  } catch {
    return false;
  }
}

/**
 * The still frame. Also what sits behind the canvas while three.js loads, so
 * the hero is never an empty black box.
 */
function CityPoster() {
  return (
    <div className="cf-city-poster" aria-hidden="true">
      <div className="cf-city-poster__glow" />
      <div className="cf-city-poster__grid" />
      <div className="cf-city-poster__horizon" />
    </div>
  );
}

export function CityHero({
  onHoldChange,
}: {
  /** Fires while the rider is held at a red light. */
  onHoldChange?: (holding: boolean, secondsLeft: number) => void;
} = {}) {
  const progress = useRef(0);
  const host = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (!hasWebGL()) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(motion.matches);
    const onMotionChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    motion.addEventListener("change", onMotionChange);

    // Defer the import past first paint so it never competes with the hero
    // copy and the search box becoming interactive.
    const idle = window.setTimeout(() => setEnabled(true), 120);

    return () => {
      motion.removeEventListener("change", onMotionChange);
      window.clearTimeout(idle);
    };
  }, []);

  // Scroll drives the camera. Written to a ref rather than state so the
  // scene reads it inside useFrame without re-rendering React every frame.
  useEffect(() => {
    const onScroll = () => {
      const node = host.current;
      if (!node) return;
      // Scroll across the whole page drives the flight, so the tour spans
      // every section rather than just this element.
      const travel = document.documentElement.scrollHeight - window.innerHeight;
      progress.current = Math.min(1, Math.max(0, window.scrollY / Math.max(1, travel)));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div ref={host} className="cf-city-stage cf-city-stage--tour">
      <CityPoster />
      {enabled && (
        <Suspense fallback={null}>
          <CityCanvas
            progress={progress}
            reducedMotion={reducedMotion}
            paused={false}
            onHoldChange={onHoldChange}
          />
        </Suspense>
      )}
    </div>
  );
}
