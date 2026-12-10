import { describe, expect, it } from 'vitest';
import { makeLockQuestion } from '../../src/logic/parentLock';

/** A seeded pseudo-random source so failures can be reproduced. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

describe('makeLockQuestion', () => {
  it('lock question has 4 distinct options containing the answer', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const q = makeLockQuestion(seeded(seed));
      expect(q.a).toBeGreaterThanOrEqual(6);
      expect(q.a).toBeLessThanOrEqual(9);
      expect(q.b).toBeGreaterThanOrEqual(6);
      expect(q.b).toBeLessThanOrEqual(9);
      expect(q.answer).toBe(q.a * q.b);
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.answer);
      expect(q.options.every((n) => Number.isInteger(n) && n > 0)).toBe(true);
    }
  });

  it('covers the whole 6..9 range and does not always put the answer first', () => {
    const rand = seeded(7);
    const as = new Set<number>();
    const positions = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const q = makeLockQuestion(rand);
      as.add(q.a);
      as.add(q.b);
      positions.add(q.options.indexOf(q.answer));
    }
    expect([...as].sort()).toEqual([6, 7, 8, 9]);
    expect(positions.size).toBe(4);
  });

  it('works with the edge values of rand', () => {
    expect(makeLockQuestion(() => 0)).toMatchObject({ a: 6, b: 6, answer: 36 });
    const q = makeLockQuestion(() => 0.999999);
    expect(q).toMatchObject({ a: 9, b: 9, answer: 81 });
    expect(new Set(q.options).size).toBe(4);
  });
});
