import { describe, it, expect } from 'vitest';
import { scheduleReview, dueItems, INTERVALS } from '../../src/logic/review';
import type { ReviewItem } from '../../src/data/types';

describe('review', () => {
  it('new review item is due tomorrow', () => {
    const r = scheduleReview(undefined, 'p', 'a', true, '2026-12-10');
    expect(r).toEqual({ profileId: 'p', itemId: 'a', box: 0, due: '2026-12-11' });
  });

  it('correct answers walk the intervals 1,3,7,30', () => {
    expect(INTERVALS).toEqual([1, 3, 7, 30]);
    let item: ReviewItem = { profileId: 'p', itemId: 'a', box: 0, due: '2026-12-10' };
    const days = [1, 3, 7, 30, 30];
    const boxes = [1, 2, 3, 4, 4];
    const on = '2026-12-10';
    days.forEach((d, i) => {
      item = scheduleReview(item, 'p', 'a', true, on);
      expect(item.box).toBe(boxes[i]);
      const expected = new Date(2026, 11, 10 + d);
      const pad = (n: number) => String(n).padStart(2, '0');
      expect(item.due).toBe(`${expected.getFullYear()}-${pad(expected.getMonth() + 1)}-${pad(expected.getDate())}`);
    });
  });

  it('wrong answer sends the item back to tomorrow', () => {
    const item: ReviewItem = { profileId: 'p', itemId: 'a', box: 3, due: '2026-12-10' };
    const r = scheduleReview(item, 'p', 'a', false, '2026-12-10');
    expect(r.box).toBe(0);
    expect(r.due).toBe('2026-12-11');
  });

  it('does not mutate its input', () => {
    const item = Object.freeze<ReviewItem>({ profileId: 'p', itemId: 'a', box: 1, due: '2026-12-10' });
    const r = scheduleReview(item, 'p', 'a', true, '2026-12-10');
    expect(r).not.toBe(item);
    expect(item.box).toBe(1);
  });

  it('dueItems includes items overdue from past days and excludes tomorrow', () => {
    const mk = (itemId: string, box: ReviewItem['box'], due: string): ReviewItem => ({ profileId: 'p', itemId, box, due });
    const items = [
      mk('tomorrow', 0, '2026-12-11'),
      mk('overdue', 2, '2026-12-01'),
      mk('todayB0', 0, '2026-12-10'),
      mk('overdueB0', 0, '2026-12-05'),
    ];
    const copy = [...items];
    const out = dueItems(items, '2026-12-10', 10);
    expect(out.map((i) => i.itemId)).toEqual(['overdueB0', 'todayB0', 'overdue']);
    expect(dueItems(items, '2026-12-10', 2)).toHaveLength(2);
    expect(items).toEqual(copy);
  });
});