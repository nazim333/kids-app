export type Lang = 'en' | 'ar';
export type AreaId =
  | 'arabic' | 'english' | 'math' | 'logic' | 'memory'
  | 'write' | 'color' | 'quran' | 'discover' | 'stories';

export const AREA_IDS: AreaId[] = [
  'arabic', 'english', 'math', 'logic', 'memory', 'write', 'color', 'quran', 'discover', 'stories',
];

export type Gender = 'boy' | 'girl';
export interface Profile {
  id: string; name: string; photo: Blob | null; grade: 1; firstLang: Lang; createdAt: number;
  /** Picks the Arabic word forms used to address the child (أَحْسَنْتَ / أَحْسَنْتِ). Unknown → boy forms. */
  gender?: Gender;
}
export interface ChildSettings {
  profileId: string;
  dailyLimitMin: number;
  areasEnabled: Record<AreaId, boolean>;
  voiceRate: number;
  music: boolean;
  startLevels: Partial<Record<string, number>>;
}
export interface SkillState { profileId: string; skillId: string; level: number; upStreak: number; downStreak: number }
export interface ReviewItem { profileId: string; itemId: string; box: 0 | 1 | 2 | 3 | 4; due: string }
export interface ActivityLog {
  id: string; profileId: string; activityId: string; area: AreaId; skillId: string;
  startedAt: number; durationSec: number; correct: number; total: number; level: number;
  /** Review item ids answered wrong in this activity (once per wrong answer); for the parent's "hard" list. */
  wrongItemIds?: string[];
}
export interface IslandState {
  profileId: string;
  placed: { pieceId: string; x: number; y: number }[];
  inventory: string[];
  stickers: string[];
  activitiesDone: number;
}
export interface UsageDay { profileId: string; date: string; secondsUsed: number; extraMin: number }
export interface DayPlan { profileId: string; date: string; activityIds: string[]; doneIds: string[]; bonusGiven: boolean }
export interface AudioOverride { clipId: string; blob: Blob }
