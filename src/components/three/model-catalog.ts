/**
 * The glTF models used in the scene, and their real dimensions.
 *
 * All assets are Kenney (kenney.nl), released under CC0 — public domain, no
 * attribution required. Provenance is recorded in public/models/CREDITS.md.
 *
 * Models are grouped by pack on disk (racing/, cars/, city/, nature/) because
 * each pack ships its own `Textures/colormap.png` and the .glb files reference
 * it by relative path. Flattening them into one folder makes every model load
 * whichever colormap happened to be there, which mis-colours most of them.
 *
 * Intrinsic sizes below were measured from the POSITION accessors in each
 * .glb. They are hard-coded deliberately: the placement planners need a
 * footprint *before* anything is loaded, so buildings and parked cars can be
 * collision-checked during layout rather than after they appear on screen.
 *
 * Pure data — no three.js, safe during SSR.
 */

export type ModelDims = {
  url: string;
  /** Intrinsic bounding size in model units: width (X), height (Y), depth (Z). */
  size: [number, number, number];
  /**
   * Lowest point of the model in its own space. Vehicles are authored with
   * their origin at axle height, so they need lifting to sit on the road.
   */
  minY: number;
};

const m = (url: string, size: [number, number, number], minY = 0): ModelDims => ({
  url,
  size,
  minY,
});

/** The rider's motorbike. Wheel nodes are named, so they can be spun. */
export const MOTORCYCLE = m("/models/racing/vehicle-motorcycle.glb", [1.09, 1.29, 1.65], -0.3);
export const MOTORCYCLE_WHEELS = { front: "wheel-front", back: "wheel-back" } as const;

/** Road vehicles. Keyed so traffic and parked cars can pick by kind. */
export const CARS = {
  sedan: m("/models/cars/sedan.glb", [1.5, 1.4, 2.5], -0.3),
  suv: m("/models/cars/suv.glb", [1.5, 1.4, 2.5], -0.3),
  taxi: m("/models/cars/taxi.glb", [1.5, 1.6, 2.7], -0.3),
  van: m("/models/cars/van.glb", [1.5, 1.4, 2.7], -0.3),
  police: m("/models/cars/police.glb", [1.5, 1.3, 2.9], -0.3),
} as const;

export const TRUCKS = {
  truck: m("/models/cars/truck.glb", [1.5, 1.4, 2.9], -0.3),
  delivery: m("/models/cars/delivery.glb", [1.5, 2.4, 3.2], -1.0),
  ambulance: m("/models/cars/ambulance.glb", [1.5, 1.8, 3.2], -0.3),
  green: m("/models/racing/vehicle-truck-green.glb", [1.5, 1.3, 2.9], -0.3),
  red: m("/models/racing/vehicle-truck-red.glb", [1.5, 1.2, 2.8], -0.3),
  yellow: m("/models/racing/vehicle-truck-yellow.glb", [1.5, 1.45, 2.8], -0.3),
} as const;

export type CarKey = keyof typeof CARS;
export type TruckKey = keyof typeof TRUCKS;

/**
 * Target on-road length, in world units. Every vehicle is scaled so its
 * longest axis matches this, which keeps a bus and a hatchback in proportion
 * with the lane width and the 19-unit vehicle spacing.
 */
export const CAR_LENGTH = 4.0;
export const TRUCK_LENGTH = 6.4;
export const BIKE_LENGTH = 2.2;

/** Roadside buildings, low-rise through to skyscrapers. */
export const BUILDINGS: ModelDims[] = [
  m("/models/city/building-a.glb", [0.88, 1.29, 0.94]),
  m("/models/city/building-e.glb", [1.64, 0.89, 1.01]),
  m("/models/city/building-h.glb", [0.88, 1.29, 1.01]),
  m("/models/city/building-i.glb", [1.24, 1.68, 1.3]),
  m("/models/city/building-k.glb", [2.08, 1.47, 0.94]),
  m("/models/city/building-skyscraper-a.glb", [1.36, 2.88, 1.36]),
  m("/models/city/building-skyscraper-b.glb", [1.36, 2.88, 1.36]),
  m("/models/city/building-skyscraper-c.glb", [1.28, 4.08, 1.39]),
  m("/models/city/building-skyscraper-d.glb", [1.29, 4.08, 1.24]),
  m("/models/city/building-skyscraper-e.glb", [1.29, 4.08, 1.24]),
];

/** Park trees. */
export const TREES: ModelDims[] = [
  m("/models/nature/tree_default.glb", [0.76, 1.71, 0.65]),
  m("/models/nature/tree_oak.glb", [0.64, 1.23, 0.74]),
  m("/models/nature/tree_pineTallA.glb", [0.39, 1.53, 0.39]),
];

/**
 * Uniform scale that makes `model` stand `height` units tall, and the
 * footprint that results.
 *
 * Returned together because the placement planners need the footprint to
 * reject overlapping plots, and it only exists once the scale is known.
 */
export function fitToHeight(model: ModelDims, height: number) {
  const scale = height / model.size[1];
  return {
    scale,
    width: model.size[0] * scale,
    depth: model.size[2] * scale,
  };
}

/** Uniform scale that makes `model`'s longest horizontal axis match `length`. */
export function fitToLength(model: ModelDims, length: number) {
  const longest = Math.max(model.size[0], model.size[2]);
  return length / longest;
}

/** Everything that should be fetched up front, so the ride does not pop in. */
export const PRELOAD_URLS: string[] = [
  MOTORCYCLE.url,
  ...Object.values(CARS).map((c) => c.url),
  ...Object.values(TRUCKS).map((t) => t.url),
  ...BUILDINGS.map((b) => b.url),
  ...TREES.map((t) => t.url),
];
