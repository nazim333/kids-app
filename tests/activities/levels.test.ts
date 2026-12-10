import { describe, expect, it } from 'vitest';
import {
  MAX_GAME_LEVEL, missingConfig, pairsConfig, sequenceConfig, stopGoConfig,
} from '../../src/activities/levels';

const LEVELS = Array.from({ length: 10 }, (_, i) => i + 1);

/** Each value is >= the one before. */
function nonDecreasing(xs: number[]): boolean {
  return xs.every((x, i) => i === 0 || x >= xs[i - 1]);
}

describe('game levels', () => {
  it('has 10 levels', () => {
    expect(MAX_GAME_LEVEL).toBe(10);
  });

  it('sequence length grows by one per level and is 2 at level 1', () => {
    expect(sequenceConfig(1).length).toBe(2);
    for (const l of LEVELS) expect(sequenceConfig(l).length).toBe(l + 1);
    expect(sequenceConfig(10).length).toBe(11);
  });

  it('sequence uses 4 pads up to level 5, 6 pads from level 6, and lights shorter with level', () => {
    for (const l of LEVELS) expect(sequenceConfig(l).pads).toBe(l >= 6 ? 6 : 4);
    expect(sequenceConfig(1).showMs).toBe(800);
    expect(sequenceConfig(10).showMs).toBe(500);
    const shows = LEVELS.map((l) => sequenceConfig(l).showMs);
    expect(nonDecreasing(shows.map((s) => -s))).toBe(true);
    for (const s of shows) expect(Number.isInteger(s)).toBe(true);
  });

  it('pairs go from 3 to 10 and from pictures to letters to word-and-picture', () => {
    expect(pairsConfig(1).pairs).toBe(3);
    expect(pairsConfig(10).pairs).toBe(10);
    const pairs = LEVELS.map((l) => pairsConfig(l).pairs);
    expect(nonDecreasing(pairs)).toBe(true);
    for (const p of pairs) expect(p).toBeGreaterThanOrEqual(3);
    for (const p of pairs) expect(p).toBeLessThanOrEqual(10);
    expect(LEVELS.map((l) => pairsConfig(l).kind)).toEqual([
      'picture', 'picture', 'picture', 'letter', 'letter', 'letter',
      'word-picture', 'word-picture', 'word-picture', 'word-picture',
    ]);
  });

  it("what's missing: 3 to 9 objects, 2 removed from level 6, shorter look time with level", () => {
    expect(missingConfig(1).objects).toBe(3);
    expect(missingConfig(10).objects).toBe(9);
    const objects = LEVELS.map((l) => missingConfig(l).objects);
    expect(nonDecreasing(objects)).toBe(true);
    for (const l of LEVELS) {
      const c = missingConfig(l);
      expect(c.removed).toBe(l >= 6 ? 2 : 1);
      // Something always stays in the scene.
      expect(c.objects - c.removed).toBeGreaterThanOrEqual(2);
    }
    expect(missingConfig(1).viewMs).toBe(5000);
    expect(missingConfig(10).viewMs).toBe(3000);
    expect(nonDecreasing(LEVELS.map((l) => -missingConfig(l).viewMs))).toBe(true);
  });

  it('stop-go gets faster and shorter go-ratio with level', () => {
    expect(stopGoConfig(1)).toEqual({ durationSec: 30, goRatio: 0.75, speedMs: 1400 });
    expect(stopGoConfig(10)).toEqual({ durationSec: 90, goRatio: 0.6, speedMs: 700 });
    for (const l of LEVELS.slice(1)) {
      const before = stopGoConfig(l - 1);
      const now = stopGoConfig(l);
      expect(now.speedMs).toBeLessThan(before.speedMs);
      expect(now.goRatio).toBeLessThan(before.goRatio);
      expect(now.durationSec).toBeGreaterThan(before.durationSec);
    }
  });

  it('clamps levels outside 1..10 and rounds fractions', () => {
    for (const f of [sequenceConfig, pairsConfig, missingConfig, stopGoConfig] as ((l: number) => unknown)[]) {
      expect(f(0)).toEqual(f(1));
      expect(f(-3)).toEqual(f(1));
      expect(f(Number.NaN)).toEqual(f(1));
      expect(f(11)).toEqual(f(10));
      expect(f(99)).toEqual(f(10));
      expect(f(Number.POSITIVE_INFINITY)).toEqual(f(10));
      expect(f(2.4)).toEqual(f(2));
      expect(f(2.6)).toEqual(f(3));
    }
  });
});
