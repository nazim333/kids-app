import type { AreaId } from '../data/types';

/** Picture and spoken name of each learning area, and where its sign stands on the island (% of the island box). */
export const AREAS: Record<AreaId, { emoji: string; name: string; sign: { x: number; y: number } }> = {
  arabic: { emoji: 'أ', name: 'Arabic', sign: { x: 22, y: 20 } },
  english: { emoji: 'A', name: 'English', sign: { x: 40, y: 12 } },
  math: { emoji: '\u{1F522}', name: 'Numbers', sign: { x: 60, y: 12 } },
  logic: { emoji: '\u{1F9E9}', name: 'Thinking games', sign: { x: 78, y: 20 } },
  memory: { emoji: '\u{1F9E0}', name: 'Memory and focus', sign: { x: 90, y: 45 } },
  write: { emoji: '✏️', name: 'Writing', sign: { x: 80, y: 76 } },
  color: { emoji: '\u{1F3A8}', name: 'Colouring', sign: { x: 60, y: 88 } },
  quran: { emoji: '\u{1F932}', name: 'Quran and manners', sign: { x: 40, y: 88 } },
  discover: { emoji: '\u{1F52D}', name: 'Discover', sign: { x: 20, y: 76 } },
  stories: { emoji: '\u{1F4DA}', name: 'Stories', sign: { x: 10, y: 45 } },
};
