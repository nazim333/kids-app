import type { FunctionComponent } from 'preact';
import type { AreaId, Lang } from '../data/types';

export interface ActivityProps {
  profileId: string;
  level: number;
  /**
   * 'en' unless the activity's def has `followsFirstLang`: then the child's first language
   * (Profile.firstLang), its starting language. Never the app's own language: menus, praise and
   * instructions elsewhere stay English.
   */
  lang: Lang;
  /** When set, the activity runs as a warm-up review of exactly these items. */
  reviewItemIds?: string[];
  onDone(r: ActivityResult): void;
}

export interface ActivityResult {
  correct: number;
  total: number;
  itemResults: { itemId: string; correct: boolean }[];
}

export interface ActivityDef {
  id: string;
  area: AreaId;
  skillId: string;
  maxLevel: number;
  icon: string;
  titleClip: { clipId?: string; text: string; lang: Lang };
  /** Review item ids starting with this prefix (e.g. 'ar:') are reviewed by this activity. */
  reviewPrefix?: string;
  /**
   * A placement game: it opens by itself on the child's first visit to its area (until a SkillState
   * for its skillId exists) and is not offered as a choice in the area or in today's plan.
   */
  placement?: boolean;
  /**
   * The language this activity teaches, when it is Arabic or English learning outside the Arabic and
   * English areas (e.g. tracing). Activities of the 'arabic' / 'english' areas need not set it.
   */
  teaches?: Lang;
  /**
   * The host passes the child's first language as `lang` (else always 'en'). Only Listen and do: its
   * instructions start in that language and the child can switch. Not Memory pairs: Arabic word cards
   * would turn a memory game into a vocabulary test for beginners.
   */
  followsFirstLang?: boolean;
  component: FunctionComponent<ActivityProps>;
}

/** The language an activity teaches ('ar' Arabic learning, 'en' English learning), or undefined for other games. */
export function teaches(def: ActivityDef): Lang | undefined {
  return def.teaches ?? (def.area === 'arabic' ? 'ar' : def.area === 'english' ? 'en' : undefined);
}

/**
 * The child's first language's learning comes first (Profile.firstLang): among the places held by
 * Arabic- and English-learning activities, those teaching `firstLang` come first, each group in its
 * own order. Every other activity keeps its place. The app's own language stays English.
 */
export function firstLangFirst(defs: ActivityDef[], firstLang: Lang): ActivityDef[] {
  const slots = defs.flatMap((d, i) => (teaches(d) ? [i] : []));
  const learning = slots.map((i) => defs[i]);
  const ordered = [...learning.filter((d) => teaches(d) === firstLang), ...learning.filter((d) => teaches(d) !== firstLang)];
  const out = [...defs];
  slots.forEach((slot, k) => { out[slot] = ordered[k]; });
  return out;
}

export const registry: Record<string, ActivityDef> = {};

export function register(def: ActivityDef): void {
  registry[def.id] = def;
}
