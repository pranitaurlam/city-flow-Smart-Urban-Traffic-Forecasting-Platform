/**
 * The signal clock.
 *
 * One source of truth for what every junction is showing. The lamp heads, the
 * ambient traffic and the rider all read from this, so a red light means the
 * same thing to all three — the signal cannot show green while traffic is held,
 * or hold the rider while the lamp says go.
 *
 * Pure: no three.js, no React. Safe to unit-check and safe during SSR.
 */

export type Aspect = "red" | "amber" | "green";

/** Seconds per aspect. Red is the three-second hold the ride waits out. */
export const CYCLE = {
  green: 9,
  amber: 1.5,
  red: 3,
} as const;

export const CYCLE_LENGTH = CYCLE.green + CYCLE.amber + CYCLE.red;

/**
 * Junctions are offset from one another so the whole route does not change
 * together. Chosen as a fraction of the cycle that does not divide evenly into
 * it, so neighbouring junctions stay out of step.
 */
const PHASE_STEP = 3.7;

export type SignalReading = {
  aspect: Aspect;
  /** Seconds until this aspect ends. */
  remaining: number;
  /** True while traffic must hold — red, and the amber running into it. */
  stop: boolean;
};

/** What junction `index` is showing at `time` seconds. */
export function aspectAt(index: number, time: number): SignalReading {
  const phase = (((time + index * PHASE_STEP) % CYCLE_LENGTH) + CYCLE_LENGTH) % CYCLE_LENGTH;

  if (phase < CYCLE.green) {
    return { aspect: "green", remaining: CYCLE.green - phase, stop: false };
  }
  if (phase < CYCLE.green + CYCLE.amber) {
    return {
      aspect: "amber",
      remaining: CYCLE.green + CYCLE.amber - phase,
      // Amber runs into red, so anything not already across must stop.
      stop: true,
    };
  }
  return { aspect: "red", remaining: CYCLE_LENGTH - phase, stop: true };
}
