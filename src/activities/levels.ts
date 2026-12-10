/**
 * Difficulty of the memory and focus games, levels 1..10 (pure functions). Each level asks a little
 * more than the one before: practice with steadily increasing challenge (spec section 8).
 */

export const MAX_GAME_LEVEL = 10;

/** A whole level in 1..10 (fractions rounded, anything else clamped; NaN → 1). */
function clampLevel(level: number): number {
  if (Number.isNaN(level)) return 1;
  return Math.min(MAX_GAME_LEVEL, Math.max(1, Math.round(level)));
}

/** From `from` at level 1 to `to` at level 10, in even steps. */
function lerp(level: number, from: number, to: number): number {
  return from + ((to - from) * (level - 1)) / (MAX_GAME_LEVEL - 1);
}

export interface SequenceConfig { length: number; pads: number; showMs: number }

/** Remember the order: `length` lights (level + 1), 4 pads (6 from level 6), each lit `showMs`. */
export function sequenceConfig(level: number): SequenceConfig {
  const l = clampLevel(level);
  return { length: l + 1, pads: l >= 6 ? 6 : 4, showMs: Math.round(lerp(l, 800, 500)) };
}

export type PairsKind = 'picture' | 'letter' | 'word-picture';
export interface PairsConfig { pairs: number; kind: PairsKind }

const PAIRS = [3, 4, 4, 5, 5, 6, 7, 8, 9, 10];

/** Memory pairs: 3..10 pairs; same pictures (1–3), Arabic letters (4–6), a word and its picture (7–10). */
export function pairsConfig(level: number): PairsConfig {
  const l = clampLevel(level);
  const kind: PairsKind = l <= 3 ? 'picture' : l <= 6 ? 'letter' : 'word-picture';
  return { pairs: PAIRS[l - 1], kind };
}

export interface MissingConfig { objects: number; removed: number; viewMs: number }

/** What's missing: 3..9 objects seen for `viewMs`, then 1 (2 from level 6) taken away. */
export function missingConfig(level: number): MissingConfig {
  const l = clampLevel(level);
  return {
    objects: 3 + Math.floor(((l - 1) * 6) / (MAX_GAME_LEVEL - 1)),
    removed: l >= 6 ? 2 : 1,
    viewMs: Math.round(lerp(l, 5000, 3000)),
  };
}

export interface ListenDoConfig { steps: number; objects: number; move: boolean }

/**
 * Listen and do: 1 step (levels 1–2) up to 5 steps (levels 9–10) in a room of 8 (level 1) to 12
 * (levels 9–10) objects; "put X on Y" joins tapping and colouring from level 3.
 */
export function listenDoConfig(level: number): ListenDoConfig {
  const l = clampLevel(level);
  return { steps: Math.ceil(l / 2), objects: Math.min(12, 8 + Math.floor((l - 1) / 2)), move: l >= 3 };
}

export interface StopGoConfig { durationSec: number; goRatio: number; speedMs: number }

/** Stop and go: a 30..90 s game; fewer awake animals (75 % → 60 %) coming faster (1400 → 700 ms). */
export function stopGoConfig(level: number): StopGoConfig {
  const l = clampLevel(level);
  return {
    durationSec: Math.round(lerp(l, 30, 90)),
    goRatio: Math.round(lerp(l, 0.75, 0.6) * 100) / 100,
    speedMs: Math.round(lerp(l, 1400, 700)),
  };
}
