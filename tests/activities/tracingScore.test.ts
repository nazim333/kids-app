import { describe, expect, it } from 'vitest';
import {
  type Pt, levelRule, resample, scoreFreeWrite, scoreStroke, strokeLength, strokePasses,
} from '../../src/activities/tracingScore';

const line: Pt[] = [[10, 50], [90, 50]];
const curve: Pt[] = [[80, 20], [50, 10], [20, 30], [30, 60], [70, 70], [60, 95]];

/** A sine wobble of `amp` units around the straight guide `line`. */
function wobble(amp: number, wavelength = 16): Pt[] {
  const out: Pt[] = [];
  for (let x = 10; x <= 90; x += 0.5) out.push([x, 50 + amp * Math.sin(((x - 10) / wavelength) * 2 * Math.PI)]);
  return out;
}

describe('resample', () => {
  it('puts a point every 2 units, keeping both ends', () => {
    const r = resample(line, 2);
    expect(r).toHaveLength(41);
    expect(r[0]).toEqual([10, 50]);
    expect(r[r.length - 1]).toEqual([90, 50]);
    expect(r[1][0]).toBeCloseTo(12);
  });

  it('keeps a single point (a tap) and drops nothing for an empty path', () => {
    expect(resample([[5, 5]], 2)).toEqual([[5, 5]]);
    expect(resample([], 2)).toEqual([]);
  });

  it('measures length along the path', () => {
    expect(strokeLength([[0, 0], [3, 4], [3, 10]])).toBeCloseTo(11);
  });
});

describe('scoreStroke', () => {
  it('perfect copy of the guide scores coverage 1 and onPath 1', () => {
    for (const g of [line, curve]) {
      const s = scoreStroke(g, g, 6);
      expect(s.coverage).toBe(1);
      expect(s.onPath).toBe(1);
      expect(s.rightDirection).toBe(true);
    }
  });

  it('a copy drawn with many more finger samples still scores 1', () => {
    const dense = resample(curve, 0.3);
    const s = scoreStroke(curve, dense, 6);
    expect(s.coverage).toBe(1);
    expect(s.onPath).toBe(1);
  });

  it('a stroke drawn backwards has rightDirection false', () => {
    const s = scoreStroke(curve, [...curve].reverse(), 6);
    expect(s.rightDirection).toBe(false);
    // Same ink, so the shape itself is fine.
    expect(s.coverage).toBe(1);
    expect(s.onPath).toBe(1);
    expect(scoreStroke(line, [[90, 50], [10, 50]], 6).rightDirection).toBe(false);
  });

  it('a closed loop drawn the wrong way round has rightDirection false', () => {
    // A circle starting at the top, going anticlockwise on screen (y grows downwards).
    const circle: Pt[] = [];
    for (let i = 0; i <= 36; i++) {
      const a = -Math.PI / 2 - (i / 36) * 2 * Math.PI;
      circle.push([50 + 30 * Math.cos(a), 50 + 30 * Math.sin(a)]);
    }
    expect(scoreStroke(circle, circle, 8).rightDirection).toBe(true);
    expect(scoreStroke(circle, [...circle].reverse(), 8).rightDirection).toBe(false);
  });

  it('a stroke covering only half the guide has low coverage but stays on the path', () => {
    const s = scoreStroke(line, [[10, 50], [50, 50]], 6);
    expect(s.coverage).toBeGreaterThan(0.45);
    expect(s.coverage).toBeLessThan(0.6);
    expect(s.onPath).toBe(1);
    expect(s.rightDirection).toBe(true);
  });

  it('a wobbly finger line within 10 units passes level 1 but not level 5', () => {
    const drawn = wobble(9);
    expect(strokePasses(scoreStroke(line, drawn, levelRule(1).tolerance), 1)).toBe(true);
    expect(strokePasses(scoreStroke(line, drawn, levelRule(5).tolerance), 5)).toBe(false);
  });

  it('a scribble across the whole box fails onPath', () => {
    const scribble: Pt[] = [];
    for (let i = 0; i <= 10; i++) scribble.push([i * 10, i % 2 === 0 ? 0 : 100]);
    scribble.push([10, 50], [90, 50]); // it also goes over the guide
    const s = scoreStroke(line, scribble, levelRule(1).tolerance);
    expect(s.coverage).toBe(1);
    expect(s.onPath).toBeLessThan(0.6);
    expect(strokePasses(s, 1)).toBe(false);
  });

  it('an empty drawing scores nothing', () => {
    expect(scoreStroke(line, [], 12)).toEqual({ coverage: 0, onPath: 0, rightDirection: false });
  });

  it('a line drawn beside the guide, further than the tolerance, fails', () => {
    const s = scoreStroke(line, [[10, 70], [90, 70]], 12);
    expect(s.coverage).toBe(0);
    expect(s.onPath).toBe(0);
  });
});

describe('levelRule / strokePasses', () => {
  it('uses the exact level 1 and level 5 rules and eases between them', () => {
    expect(levelRule(1)).toEqual({ tolerance: 12, coverage: 0.7, onPath: 0.6, direction: false });
    expect(levelRule(5)).toEqual({ tolerance: 6, coverage: 0.85, onPath: 0.8, direction: true });
    const l3 = levelRule(3);
    expect(l3.tolerance).toBeCloseTo(9);
    expect(l3.coverage).toBeCloseTo(0.775);
    expect(l3.onPath).toBeCloseTo(0.7);
    expect(levelRule(2).direction).toBe(true);
    // Out-of-range levels are clamped.
    expect(levelRule(0)).toEqual(levelRule(1));
    expect(levelRule(9)).toEqual(levelRule(5));
  });

  it('applies the thresholds inclusively', () => {
    expect(strokePasses({ coverage: 0.7, onPath: 0.6, rightDirection: false }, 1)).toBe(true);
    expect(strokePasses({ coverage: 0.69, onPath: 0.9, rightDirection: true }, 1)).toBe(false);
    expect(strokePasses({ coverage: 0.9, onPath: 0.59, rightDirection: true }, 1)).toBe(false);
    expect(strokePasses({ coverage: 0.85, onPath: 0.8, rightDirection: true }, 5)).toBe(true);
  });

  it('ignores direction at level 1 and requires it from level 2', () => {
    const backwards = { coverage: 1, onPath: 1, rightDirection: false };
    expect(strokePasses(backwards, 1)).toBe(true);
    expect(strokePasses(backwards, 2)).toBe(false);
    expect(strokePasses(backwards, 5)).toBe(false);
  });
});

describe('scoreFreeWrite', () => {
  const glyph = [{ points: [[50, 10], [50, 90]] as Pt[] }, { points: [[20, 50], [80, 50]] as Pt[] }];

  it('passes a smaller, shifted copy of the letter (it is fitted to the guide box first)', () => {
    const small = glyph.map((s) => s.points.map(([x, y]): Pt => [x / 2 + 10, y / 2 + 30]));
    expect(scoreFreeWrite(glyph, small, 5)).toBe(true);
  });

  it('fails when a stroke is missing or the ink is something else', () => {
    expect(scoreFreeWrite(glyph, [glyph[0].points], 3)).toBe(false);
    const circle: Pt[] = [];
    for (let i = 0; i <= 24; i++) circle.push([50 + 40 * Math.cos(i / 4), 50 + 40 * Math.sin(i / 4)]);
    expect(scoreFreeWrite(glyph, [circle], 3)).toBe(false);
    expect(scoreFreeWrite(glyph, [], 3)).toBe(false);
  });
});
