import { describe, expect, it } from 'vitest';
import { ARABIC_LETTERS } from '../../src/content/arabicLetters';
import { ARABIC_STROKES } from '../../src/content/strokes/arabic';
import { DIGIT_STROKES } from '../../src/content/strokes/digits';
import { LATIN_STROKES } from '../../src/content/strokes/latin';
import type { StrokeGlyph } from '../../src/content/strokes/types';

const LOWER = 'abcdefghijklmnopqrstuvwxyz'.split('');
const UPPER = LOWER.map((c) => c.toUpperCase());
const inBox = ([x, y]: [number, number]) => x >= 0 && x <= 100 && y >= 0 && y <= 100;

function check(g: StrokeGlyph) {
  expect(g.strokes.length, g.id).toBeGreaterThan(0);
  for (const s of g.strokes) {
    expect(s.points.length, g.id).toBeGreaterThanOrEqual(2);
    for (const p of s.points) expect(inBox(p), `${g.id} ${p}`).toBe(true);
  }
  for (const d of g.dots ?? []) expect(inBox(d), `${g.id} dot ${d}`).toBe(true);
}

describe('stroke data', () => {
  it('every Arabic letter, Latin letter and digit has at least one stroke, points inside 0..100', () => {
    expect(ARABIC_STROKES.map((g) => g.id)).toEqual(ARABIC_LETTERS.map((l) => l.id));
    expect(LATIN_STROKES.map((g) => g.id).sort()).toEqual([...LOWER, ...UPPER].sort());
    expect(DIGIT_STROKES.map((g) => g.id)).toEqual('0123456789'.split(''));
    for (const g of [...ARABIC_STROKES, ...LATIN_STROKES, ...DIGIT_STROKES]) check(g);
  });

  it('dotted letters have the right number of dots to tap', () => {
    const dots = (id: string) => ARABIC_STROKES.find((g) => g.id === id)!.dots?.length ?? 0;
    const expected: Record<string, number> = {
      ba: 1, ta: 2, tha: 3, jim: 1, kha: 1, dhal: 1, zay: 1, shin: 3, dad: 1, zaa: 1, ghayn: 1, fa: 1, qaf: 2, nun: 1, ya: 2,
    };
    for (const l of ARABIC_LETTERS) expect(dots(l.id), l.id).toBe(expected[l.id] ?? 0);
    const latinDots = (id: string) => LATIN_STROKES.find((g) => g.id === id)!.dots?.length ?? 0;
    expect(latinDots('i')).toBe(1);
    expect(latinDots('j')).toBe(1);
  });
});
