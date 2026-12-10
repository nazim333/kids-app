import type { Piece } from '../content/pieces';
import { STICKERS } from '../content/stickers';
import type { DayPlan, IslandState } from '../data/types';

const CHOICES = 3;
const STICKER_EVERY = 5;

/** Every piece the child has, on the island or in the tray. */
export function ownedPieces(island: IslandState): Set<string> {
  return new Set([...island.placed.map((x) => x.pieceId), ...island.inventory]);
}

/**
 * 3 pieces not yet owned, lowest tier first, in catalog order (deterministic, no randomness).
 * A tier opens as soon as the tiers below it can no longer fill the offer.
 */
export function pieceChoices(island: IslandState, catalog: Piece[]): string[] {
  const owned = ownedPieces(island);
  return catalog
    .map((piece, index) => ({ piece, index }))
    .filter(({ piece }) => !owned.has(piece.id))
    .sort((a, b) => a.piece.tier - b.piece.tier || a.index - b.index)
    .slice(0, CHOICES)
    .map(({ piece }) => piece.id);
}

/** The next n stickers (catalog order) the child does not have yet. */
export function nextStickers(have: string[], n: number): string[] {
  if (n <= 0) return [];
  const owned = new Set(have);
  return STICKERS.filter((s) => !owned.has(s.id)).slice(0, n).map((s) => s.id);
}

/** A sticker every 5th activity, and one when an item reaches box 4 (mastered). */
export function stickersEarned(before: IslandState, after: IslandState, event: { masteredItemId?: string }): string[] {
  const milestones = Math.floor(after.activitiesDone / STICKER_EVERY) - Math.floor(before.activitiesDone / STICKER_EVERY);
  const count = Math.max(0, milestones) + (event.masteredItemId ? 1 : 0);
  return nextStickers(after.stickers, count);
}

/** True once: when every plan activity is done and the bonus has not been given. */
export function planBonus(plan: DayPlan): boolean {
  return !plan.bonusGiven && plan.activityIds.length > 0 && plan.activityIds.every((id) => plan.doneIds.includes(id));
}
