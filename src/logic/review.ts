import type { ReviewItem } from '../data/types';
import { addDays } from './dates';

export const INTERVALS = [1, 3, 7, 30];

type Box = ReviewItem['box'];

export function scheduleReview(
  item: ReviewItem | undefined,
  profileId: string,
  itemId: string,
  correct: boolean,
  on: string,
): ReviewItem {
  if (!item || !correct) {
    return { profileId, itemId, box: 0, due: addDays(on, 1) };
  }
  const box = Math.min(item.box + 1, 4) as Box;
  return { profileId, itemId, box, due: addDays(on, INTERVALS[Math.min(box, 4) - 1]) };
}

export function dueItems(items: ReviewItem[], on: string, limit: number): ReviewItem[] {
  return items
    .filter((i) => i.due <= on)
    .sort((a, b) => a.box - b.box || (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))
    .slice(0, limit);
}