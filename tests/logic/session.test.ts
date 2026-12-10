// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { all, get, put } from '../../src/data/db';
import { register, registry, type ActivityDef } from '../../src/activities/types';
import { PIECES } from '../../src/content/pieces';
import {
  choosePiece, completeActivity, emptyIsland, needsMoveBreak, warmUpGroups, warmUpItems,
} from '../../src/logic/session';
import { today } from '../../src/logic/dates';
import { wipe } from '../data/helpers';

const def: ActivityDef = {
  id: 'count', area: 'math', skillId: 'math.count', maxLevel: 5, icon: '\u{1F522}',
  titleClip: { text: 'Counting', lang: 'en' }, reviewPrefix: 'n:', component: () => null,
};

describe('session', () => {
  beforeEach(wipe);
  afterEach(() => { delete registry.count; delete registry.other; });

  it('completeActivity logs, levels up after 3 good results, and returns 3 piece choices', async () => {
    await put('island', emptyIsland('p'));
    const good = { correct: 4, total: 5, itemResults: [{ itemId: 'n:1', correct: true }] };
    let out: Awaited<ReturnType<typeof completeActivity>> | undefined;
    for (let i = 0; i < 3; i++) {
      out = await completeActivity('p', def, good, 1_000_000 * i, 1_000_000 * i + 60_000);
    }
    const logs = (await all('logs')).filter((l) => l.profileId === 'p');
    expect(logs).toHaveLength(3);
    expect(logs[0]).toMatchObject({
      activityId: 'count', area: 'math', skillId: 'math.count', correct: 4, total: 5, durationSec: 60, level: 1,
    });
    expect(await get('skills', ['p', 'math.count'])).toMatchObject({ level: 2, upStreak: 0, downStreak: 0 });
    expect((await get('reviews', ['p', 'n:1']))?.box).toBe(2);
    expect((await get('island', 'p'))?.activitiesDone).toBe(3);
    expect(out!.newPieceChoices).toHaveLength(3);
    expect(new Set(out!.newPieceChoices).size).toBe(3);
    for (const id of out!.newPieceChoices) expect(PIECES.some((p) => p.id === id)).toBe(true);
  });

  it('the log remembers which items were answered wrong (for the parent progress page)', async () => {
    const r = {
      correct: 1, total: 3,
      itemResults: [{ itemId: 'n:1', correct: false }, { itemId: 'n:2', correct: true }, { itemId: 'n:1', correct: false }],
    };
    await completeActivity('p', def, r, 0, 1000);
    const [log] = await all('logs');
    expect(log.wrongItemIds).toEqual(['n:1', 'n:1']);
  });

  it('an item answered right in the warm-up and again in the lesson moves up one box only', async () => {
    const on = today(new Date(1000));
    await put('reviews', { profileId: 'p', itemId: 'n:1', box: 1, due: on });
    const r = { correct: 1, total: 1, itemResults: [{ itemId: 'n:1', correct: true }, { itemId: 'n:1', correct: true }] };
    await completeActivity('p', def, r, 0, 1000);
    expect((await get('reviews', ['p', 'n:1']))?.box).toBe(2);
  });

  it('an item answered right once and wrong once in one activity goes back to box 0', async () => {
    const on = today(new Date(1000));
    for (const pair of [[true, false], [false, true]]) {
      await put('reviews', { profileId: 'p', itemId: 'n:1', box: 2, due: on });
      const r = { correct: 1, total: 2, itemResults: pair.map((correct) => ({ itemId: 'n:1', correct })) };
      await completeActivity('p', def, r, 0, 1000);
      expect((await get('reviews', ['p', 'n:1']))?.box, String(pair)).toBe(0);
    }
  });

  it('a poor result counts as not correct for the skill', async () => {
    await completeActivity('p', def, { correct: 3, total: 5, itemResults: [] }, 0, 1000);
    expect(await get('skills', ['p', 'math.count'])).toMatchObject({ level: 1, upStreak: 0, downStreak: 1 });
  });

  it('completeActivity marks the plan done and gives the plan bonus once', async () => {
    const date = today(new Date(5000));
    await put('plans', { profileId: 'p', date, activityIds: ['count', 'a', 'b'], doneIds: ['a', 'b'], bonusGiven: false });
    const r = { correct: 1, total: 1, itemResults: [] };
    const first = await completeActivity('p', def, r, 0, 5000);
    expect(first.planBonus).toBe(true);
    expect(first.stickers).toHaveLength(1);
    const plan = await get('plans', ['p', date]);
    expect(plan).toMatchObject({ doneIds: ['a', 'b', 'count'], bonusGiven: true });
    expect((await completeActivity('p', def, r, 0, 5000)).planBonus).toBe(false);
    expect((await get('island', 'p'))?.stickers).toEqual(first.stickers);
  });

  it('choosePiece puts the chosen piece in the inventory', async () => {
    await put('island', emptyIsland('p'));
    await choosePiece('p', PIECES[0].id);
    expect((await get('island', 'p'))?.inventory).toEqual([PIECES[0].id]);
  });

  it('needsMoveBreak is true after the 4th and 8th activity only', () => {
    const hits = Array.from({ length: 10 }, (_, i) => i).filter(needsMoveBreak);
    expect(hits).toEqual([4, 8]);
  });

  it('warmUpItems returns up to 3 due items for that profile', async () => {
    for (const itemId of ['n:1', 'n:2', 'n:3', 'n:4']) {
      await put('reviews', { profileId: 'p', itemId, box: 0, due: '2026-12-09' });
    }
    await put('reviews', { profileId: 'p', itemId: 'n:5', box: 0, due: '2026-12-11' });
    await put('reviews', { profileId: 'q', itemId: 'n:9', box: 0, due: '2026-12-01' });
    const items = await warmUpItems('p', '2026-12-10');
    expect(items).toHaveLength(3);
    expect(items.every((i) => i.profileId === 'p' && i.due <= '2026-12-10')).toBe(true);
  });

  it('warmUpGroups groups by registered prefix and skips unknown prefixes', () => {
    register(def);
    register({ ...def, id: 'other', reviewPrefix: 'o:' });
    const mk = (itemId: string) => ({ profileId: 'p', itemId, box: 0 as const, due: '2026-12-01' });
    expect(warmUpGroups([mk('n:1'), mk('zz:1'), mk('o:1'), mk('n:2')])).toEqual([
      { activityId: 'count', itemIds: ['n:1', 'n:2'] },
      { activityId: 'other', itemIds: ['o:1'] },
    ]);
  });
});
