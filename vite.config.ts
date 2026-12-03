// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import type { Plugin } from "vite";

/**
 * Strips TanStack Devtools' click-to-source attribute out of the 3D scene.
 *
 * In dev, the bundled devtools plugin adds `data-tsd-source="file:line:col"` to
 * every JSX element. That is fine for DOM elements, but react-three-fiber
 * treats a dashed prop as a nested path into the three.js object — so
 * `data-tsd-source` is read as object.data.tsd.source, `data` is undefined, and
 * R3F throws:
 *
 *   R3F: Cannot set "data-tsd-source". Ensure it is an object before setting
 *   "tsd-source".
 *
 * That took down the whole <Canvas> in dev (1,296 unhandled errors in one
 * session) while the production build, which has no devtools, was fine. The
 * plugin exposes no option to disable or scope the injection, so we remove the
 * attribute again after it has been added, and only for the files that render
 * three.js elements. Click-to-source keeps working everywhere else.
 */
function stripDevtoolsSourceFromThreeScene(): Plugin {
  const ATTRIBUTE = /"data-tsd-source":\s*"[^"]*",?\s*/g;
  return {
    name: "cityflow:strip-tsd-source-from-three",
    // Must run after the devtools transform has injected the attribute.
    enforce: "post",
    transform(code, id) {
      if (!id.includes("/components/three/")) return null;
      if (!code.includes("data-tsd-source")) return null;
      // Source maps are dropped deliberately: this only runs on five files in
      // dev, and re-mapping is not worth the complexity.
      return { code: code.replace(ATTRIBUTE, ""), map: null };
    },
  };
}

export default defineConfig({
  plugins: [stripDevtoolsSourceFromThreeScene()],
  vite: {
    server: {
      /*
       * Mirror the production /api rewrite from vercel.json.
       *
       * In production Vercel rewrites /api/* to the backend deployment, so the
       * frontend can fetch same-origin. The dev server has no such rule, so
       * every live data call 404'd locally and the map rendered without its
       * figures — a difference between dev and production that is easy to
       * mistake for a broken API.
       */
      proxy: {
        "/api": {
          target: "https://cityflow-api.vercel.app",
          changeOrigin: true,
          secure: true,
        },
      },
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
