import { describe, it, expect } from 'vitest';
import { nextSkill } from '../../src/logic/adaptive';
import type { SkillState } from '../../src/data/types';

const base: SkillState = { profileId: 'p', skillId: 's', level: 2, upStreak: 0, downStreak: 0 };
const run = (s: SkillState, results: boolean[], max = 5) =>
  results.reduce((acc, r) => nextSkill(acc, r, max), s);

describe('nextSkill', () => {
  it('level goes up after exactly 3 correct in a row', () => {
    const two = run(base, [true, true]);
    expect(two.level).toBe(2);
    const three = nextSkill(two, true, 5);
    expect(three.level).toBe(3);
    expect(three.upStreak).toBe(0);
    expect(three.downStreak).toBe(0);
  });

  it('goes down after 2 wrong in a row', () => {
    const one = run(base, [false]);
    expect(one.level).toBe(2);
    const two = nextSkill(one, false, 5);
    expect(two.level).toBe(1);
    expect(two.downStreak).toBe(0);
  });

  it('never below 1 or above max', () => {
    expect(run({ ...base, level: 1 }, [false, false, false, false]).level).toBe(1);
    expect(run({ ...base, level: 5 }, [true, true, true, true, true, true]).level).toBe(5);
  });

  it('a wrong answer resets the up streak', () => {
    const s = run(base, [true, true, false, true, true]);
    expect(s.level).toBe(2);
    expect(s.upStreak).toBe(2);
    expect(s.downStreak).toBe(0);
  });

  it('does not mutate its input', () => {
    const input = Object.freeze({ ...base });
    const out = nextSkill(input, true, 5);
    expect(out).not.toBe(input);
    expect(input.upStreak).toBe(0);
  });
});