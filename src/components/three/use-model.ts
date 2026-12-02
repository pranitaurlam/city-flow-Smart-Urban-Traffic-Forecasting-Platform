/**
 * Loads a glTF and returns a per-instance clone with shadows enabled.
 *
 * Every model in the scene needs the same three things: a clone (the loader
 * caches one scene object and shares it, so mutating it moves every other
 * user), `castShadow`/`receiveShadow` on each mesh (a shadow-casting light does
 * nothing until meshes opt in), and a stable identity so React does not rebuild
 * it each render.
 *
 * Doing that in one place keeps the five call sites from drifting apart — an
 * earlier version set shadows on the bike only, so it was the one object in the
 * scene grounded by a shadow while everything else floated.
 */
import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";

export type ModelOptions = {
  /**
   * Whether this model casts a shadow. Defaults to true.
   *
   * Turn it off for dense clusters where the cost is real and the payoff is
   * not: the park's 76 trees already shade each other visually, and putting
   * them all in the shadow pass doubles their draw calls for almost no visible
   * difference.
   */
  castShadow?: boolean;
};

export function useModel(url: string, options: ModelOptions = {}): THREE.Object3D {
  const { scene } = useGLTF(url);
  const castShadow = options.castShadow ?? true;
  return useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = castShadow;
      // Buildings and vehicles catch shadows from each other, not just the sun.
      mesh.receiveShadow = true;
    });
    return copy;
  }, [scene, castShadow]);
}
