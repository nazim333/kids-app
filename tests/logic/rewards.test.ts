import { describe, expect, it } from 'vitest';
import { PIECES } from '../../src/content/pieces';
import { STICKERS } from '../../src/content/stickers';
import { pieceChoices, planBonus, stickersEarned } from '../../src/logic/rewards';
import type { DayPlan, IslandState } from '../../src/data/types';

const island = (over: Partial<IslandState> = {}): IslandState => ({
  profileId: 'p', placed: [], inventory: [], stickers: [], activitiesDone: 0, ...over,
});

describe('rewards', () => {
  it('the catalog has at least 60 unique pieces over 5 tiers, including the Maqam Echahid', () => {
    expect(PIECES.length).toBeGreaterThanOrEqual(60);
    expect(new Set(PIECES.map((p) => p.id)).size).toBe(PIECES.length);
    expect([...new Set(PIECES.map((p) => p.tier))].sort()).toEqual([1, 2, 3, 4, 5]);
    for (const id of ['mosque', 'school', 'maqam-echahid']) expect(PIECES.some((p) => p.id === id)).toBe(true);
  });

  it('pieceChoices never offers a piece already owned and is the same for the same state', () => {
    const tier1 = PIECES.filter((p) => p.tier === 1).map((p) => p.id);
    const fresh = pieceChoices(island(), PIECES);
    expect(fresh).toEqual(tier1.slice(0, 3));

    const owned = island({
      placed: [{ pieceId: tier1[0], x: 1, y: 1 }],
      inventory: [tier1[1], tier1[3]],
      activitiesDone: 3,
    });
    const a = pieceChoices(owned, PIECES);
    expect(a).toHaveLength(3);
    for (const id of [tier1[0], tier1[1], tier1[3]]) expect(a).not.toContain(id);
    expect(pieceChoices(owned, PIECES)).toEqual(a);
    expect(a).toEqual([tier1[2], tier1[4], tier1[5]]);

    // When the lowest tier is nearly all owned, the next tier fills the offer.
    const almost = island({ inventory: tier1.slice(1) });
    const tier2 = PIECES.filter((p) => p.tier === 2).map((p) => p.id);
    expect(pieceChoices(almost, PIECES)).toEqual([tier1[0], tier2[0], tier2[1]]);

    // Everything owned: nothing to offer.
    expect(pieceChoices(island({ inventory: PIECES.map((p) => p.id) }), PIECES)).toEqual([]);
  });

  it('a sticker is earned on the 5th, 10th activity', () => {
    let state = island();
    const earnedAt: number[] = [];
    for (let n = 1; n <= 11; n++) {
      const after = { ...state, activitiesDone: n };
      const got = stickersEarned(state, after, {});
      if (got.length) earnedAt.push(n);
      state = { ...after, stickers: [...after.stickers, ...got] };
    }
    expect(earnedAt).toEqual([5, 10]);
    expect(state.stickers).toEqual([STICKERS[0].id, STICKERS[1].id]);
  });

  it('a sticker is earned when an item is mastered, never one already owned', () => {
    const before = island({ stickers: [STICKERS[0].id], activitiesDone: 1 });
    const after = { ...before, activitiesDone: 2 };
    expect(stickersEarned(before, after, { masteredItemId: 'ar:ba' })).toEqual([STICKERS[1].id]);
    const both = stickersEarned({ ...before, activitiesDone: 4 }, { ...after, activitiesDone: 5 }, { masteredItemId: 'x' });
    expect(both).toEqual([STICKERS[1].id, STICKERS[2].id]);
  });

  it('planBonus is true once when all 3 plan activities are done', () => {
    const plan: DayPlan = { profileId: 'p', date: '2026-12-10', activityIds: ['a', 'b', 'c'], doneIds: [], bonusGiven: false };
    expect(planBonus(plan)).toBe(false);
    expect(planBonus({ ...plan, doneIds: ['a', 'c'] })).toBe(false);
    expect(planBonus({ ...plan, doneIds: ['a', 'c', 'b'] })).toBe(true);
    expect(planBonus({ ...plan, doneIds: ['a', 'c', 'b'], bonusGiven: true })).toBe(false);
  });
});
