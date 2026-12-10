import type { FunctionComponent } from 'preact';
import type { AreaId, Lang } from '../data/types';

export interface ActivityProps {
  profileId: string;
  level: number;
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
  component: FunctionComponent<ActivityProps>;
}

export const registry: Record<string, ActivityDef> = {};

export function register(def: ActivityDef): void {
  registry[def.id] = def;
}
