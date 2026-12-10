import type { SkillState } from '../data/types';

const UP_AFTER = 3;
const DOWN_AFTER = 2;

export function nextSkill(s: SkillState, correct: boolean, maxLevel: number): SkillState {
  let { level, upStreak, downStreak } = s;
  if (correct) {
    upStreak += 1;
    downStreak = 0;
    if (upStreak >= UP_AFTER) {
      if (level < maxLevel) level += 1;
      upStreak = 0;
    }
  } else {
    downStreak += 1;
    upStreak = 0;
    if (downStreak >= DOWN_AFTER) {
      if (level > 1) level -= 1;
      downStreak = 0;
    }
  }
  level = Math.max(1, Math.min(maxLevel, level));
  return { ...s, level, upStreak, downStreak };
}