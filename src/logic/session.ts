import { registry, type ActivityDef, type ActivityResult } from '../activities/types';
import { PIECES } from '../content/pieces';
import { all, get, put, putMany, type StoreName } from '../data/db';
import type { ActivityLog, IslandState, ReviewItem, SkillState } from '../data/types';
import { nextSkill } from './adaptive';
import { today } from './dates';
import { dueItems, scheduleReview } from './review';
import { nextStickers, pieceChoices, planBonus, stickersEarned } from './rewards';

const GOOD_RATIO = 0.8;
const MOVE_BREAK_EVERY = 4;
const WARM_UP_MAX = 3;

export function emptyIsland(profileId: string): IslandState {
  return { profileId, placed: [], inventory: [], stickers: [], activitiesDone: 0 };
}

async function skillState(profileId: string, def: ActivityDef): Promise<SkillState> {
  const saved = await get('skills', [profileId, def.skillId]);
  if (saved) return saved;
  const start = (await get('settings', profileId))?.startLevels[def.skillId] ?? 1;
  return { profileId, skillId: def.skillId, level: Math.max(1, Math.min(def.maxLevel, start)), upStreak: 0, downStreak: 0 };
}

/** The level the child plays this activity at (saved skill, else the parent's start level, else 1). */
export async function currentLevel(profileId: string, def: ActivityDef): Promise<number> {
  return (await skillState(profileId, def)).level;
}

/**
 * Records a finished activity in one transaction: log, skill level, review items, island
 * (count + stickers) and today's plan. Returns the 3 piece choices to offer.
 */
export async function completeActivity(
  profileId: string,
  def: ActivityDef,
  r: ActivityResult,
  startedAt: number,
  now: number,
): Promise<{ newPieceChoices: string[]; stickers: string[]; planBonus: boolean }> {
  const on = today(new Date(now));
  const skill = await skillState(profileId, def);
  const writes: { store: StoreName; value: unknown }[] = [];

  const log: ActivityLog = {
    id: `${profileId}:${def.id}:${startedAt}:${now}`,
    profileId, activityId: def.id, area: def.area, skillId: def.skillId,
    startedAt, durationSec: Math.max(0, Math.round((now - startedAt) / 1000)),
    correct: r.correct, total: r.total, level: skill.level,
    wrongItemIds: r.itemResults.filter((x) => !x.correct).map((x) => x.itemId),
  };
  writes.push({ store: 'logs', value: log });

  // An activity with nothing to score (total 0) says nothing about the skill.
  if (r.total > 0) {
    writes.push({ store: 'skills', value: nextSkill(skill, r.correct / r.total >= GOOD_RATIO, def.maxLevel) });
  }

  // One review step per item per activity: the same item can be answered more than once (warm-up
  // answers are merged in, and a lesson can ask again). It counts as right only if every answer was.
  const answers = new Map<string, boolean>();
  for (const { itemId, correct } of r.itemResults) answers.set(itemId, (answers.get(itemId) ?? true) && correct);
  let masteredItemId: string | undefined;
  for (const [itemId, correct] of answers) {
    const before: ReviewItem | undefined = await get('reviews', [profileId, itemId]);
    const after = scheduleReview(before, profileId, itemId, correct, on);
    if (after.box === 4 && (before?.box ?? 0) < 4) masteredItemId ??= itemId;
    writes.push({ store: 'reviews', value: after });
  }

  const before = (await get('island', profileId)) ?? emptyIsland(profileId);
  const counted: IslandState = { ...before, activitiesDone: before.activitiesDone + 1 };
  const stickers = stickersEarned(before, counted, { masteredItemId });

  let bonus = false;
  const plan = await get('plans', [profileId, on]);
  if (plan && plan.activityIds.includes(def.id) && !plan.doneIds.includes(def.id)) {
    const updated = { ...plan, doneIds: [...plan.doneIds, def.id] };
    bonus = planBonus(updated);
    if (bonus) {
      updated.bonusGiven = true;
      stickers.push(...nextStickers([...counted.stickers, ...stickers], 1));
    }
    writes.push({ store: 'plans', value: updated });
  }

  const after: IslandState = { ...counted, stickers: [...counted.stickers, ...stickers] };
  writes.push({ store: 'island', value: after });

  await putMany(writes);
  return { newPieceChoices: pieceChoices(after, PIECES), stickers, planBonus: bonus };
}

/** Puts the piece the child picked into the island tray (once). */
export async function choosePiece(profileId: string, pieceId: string): Promise<void> {
  const island = (await get('island', profileId)) ?? emptyIsland(profileId);
  if (island.inventory.includes(pieceId) || island.placed.some((x) => x.pieceId === pieceId)) return;
  await put('island', { ...island, inventory: [...island.inventory, pieceId] });
}

/** A move break after every 4th activity of the session. */
export function needsMoveBreak(activitiesThisSession: number): boolean {
  return activitiesThisSession > 0 && activitiesThisSession % MOVE_BREAK_EVERY === 0;
}

const sessionCounts = new Map<string, number>();

/** Counts one more finished activity in this app session; returns the new count. */
export function noteActivityDone(profileId: string): number {
  const n = (sessionCounts.get(profileId) ?? 0) + 1;
  sessionCounts.set(profileId, n);
  return n;
}

export function resetSessions(): void {
  sessionCounts.clear();
}

/** Up to 3 review items due on `on` for this child. */
export async function warmUpItems(profileId: string, on: string): Promise<ReviewItem[]> {
  const mine = (await all('reviews')).filter((i) => i.profileId === profileId);
  return dueItems(mine, on, WARM_UP_MAX);
}

/** Groups due items by the registered activity owning their prefix; items with no activity are skipped. */
export function warmUpGroups(items: ReviewItem[]): { activityId: string; itemIds: string[] }[] {
  const defs = Object.values(registry).filter((d) => d.reviewPrefix);
  const groups: { activityId: string; itemIds: string[] }[] = [];
  for (const item of items) {
    const def = defs.find((d) => item.itemId.startsWith(d.reviewPrefix!));
    if (!def) continue;
    const group = groups.find((g) => g.activityId === def.id);
    if (group) group.itemIds.push(item.itemId);
    else groups.push({ activityId: def.id, itemIds: [item.itemId] });
  }
  return groups;
}
