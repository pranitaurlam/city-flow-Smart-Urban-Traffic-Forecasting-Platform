/**
 * SSR-safe shell around the Bengaluru data map.
 *
 * Loads two things the scene cannot work without: the baked OpenStreetMap road
 * network, and the live corridor figures from the CityFlow API. The map is
 * drawn as soon as the roads arrive; the congestion colouring appears when the
 * API answers, so a cold backend delays the numbers rather than the whole page.
 */
import { lazy, Suspense, useEffect, useRef, useState } from "react";

import { fetchAreas, fetchRoads, type AreaStats, type RoadNetwork } from "./city-data";

const NetworkCanvas = lazy(() => import("./network-canvas"));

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

export type MapStatus = {
  roads: "loading" | "ready" | "failed";
  areas: "loading" | "ready" | "failed";
};

export function NetworkMap({
  active,
  onStatusChange,
  onAreasChange,
}: {
  /** Which corridor the reader is on; drives the highlight. */
  active: number;
  onStatusChange?: ((status: MapStatus) => void) | undefined;
  onAreasChange?: ((areas: AreaStats[]) => void) | undefined;
}) {
  const progress = useRef(0);
  const host = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [network, setNetwork] = useState<RoadNetwork | null>(null);
  const [areas, setAreas] = useState<AreaStats[]>([]);
  const [status, setStatus] = useState<MapStatus>({ roads: "loading", areas: "loading" });

  // Report status upward without making it a render dependency.
  const statusCallback = useRef(onStatusChange);
  statusCallback.current = onStatusChange;
  const areasCallback = useRef(onAreasChange);
  areasCallback.current = onAreasChange;

  useEffect(() => {
    statusCallback.current?.(status);
  }, [status]);

  useEffect(() => {
    if (!hasWebGL()) {
      setStatus((s) => ({ ...s, roads: "failed" }));
      return;
    }
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(motion.matches);
    const onMotionChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    motion.addEventListener("change", onMotionChange);
    const idle = window.setTimeout(() => setEnabled(true), 100);
    return () => {
      motion.removeEventListener("change", onMotionChange);
      window.clearTimeout(idle);
    };
  }, []);

  // The road network: a baked file, so this should always succeed.
  useEffect(() => {
    const abort = new AbortController();
    fetchRoads(abort.signal)
      .then((data) => {
        setNetwork(data);
        setStatus((s) => ({ ...s, roads: "ready" }));
      })
      .catch((error: unknown) => {
        if ((error as Error)?.name === "AbortError") return;
        setStatus((s) => ({ ...s, roads: "failed" }));
      });
    return () => abort.abort();
  }, []);

  // Live figures. Allowed to fail: the map still draws without them.
  useEffect(() => {
    const abort = new AbortController();
    fetchAreas(abort.signal)
      .then((data) => {
        setAreas(data);
        areasCallback.current?.(data);
        setStatus((s) => ({ ...s, areas: data.length ? "ready" : "failed" }));
      })
      .catch((error: unknown) => {
        if ((error as Error)?.name === "AbortError") return;
        setStatus((s) => ({ ...s, areas: "failed" }));
      });
    return () => abort.abort();
  }, []);

  // Scroll across the whole page drives the camera.
  useEffect(() => {
    const onScroll = () => {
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
    <div ref={host} className="cf-map-stage">
      {/* Static backdrop: the page is never an empty black box. */}
      <div className="cf-map-poster" aria-hidden="true" />
      {enabled && network && (
        <Suspense fallback={null}>
          <NetworkCanvas
            progress={progress}
            network={network}
            areas={areas}
            active={active}
            reducedMotion={reducedMotion}
          />
        </Suspense>
      )}
    </div>
  );
}
