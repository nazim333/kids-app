// @vitest-environment node
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { all, defaultSettings, deleteProfileData, get, put, putMany } from '../../src/data/db';
import { mkProfile, wipe } from './helpers';

describe('db', () => {
  beforeEach(wipe);

  it('putMany writes rows to several stores in one go', async () => {
    await putMany([
      { store: 'profiles', value: mkProfile('z') },
      { store: 'settings', value: defaultSettings('z') },
    ]);
    expect((await get('profiles', 'z'))?.name).toBe('z');
    expect((await get('settings', 'z'))?.profileId).toBe('z');
  });

  it('put then get returns the profile', async () => {
    await put('profiles', mkProfile('a'));
    expect((await get('profiles', 'a'))?.name).toBe('a');
  });

  it('deleteProfileData removes rows from every store for that profile only', async () => {
    for (const p of ['a', 'b']) {
      await put('profiles', mkProfile(p));
      await put('settings', defaultSettings(p));
      await put('skills', { profileId: p, skillId: 's', level: 1, upStreak: 0, downStreak: 0 });
      await put('reviews', { profileId: p, itemId: 'i', box: 1, due: '2026-01-01' });
      await put('logs', { id: 'l' + p, profileId: p, activityId: 'x', area: 'math', skillId: 's', startedAt: 1, durationSec: 1, correct: 1, total: 1, level: 1 });
      await put('island', { profileId: p, placed: [], inventory: [], stickers: [], activitiesDone: 0 });
      await put('usage', { profileId: p, date: '2026-01-01', secondsUsed: 1, extraMin: 0 });
      await put('plans', { profileId: p, date: '2026-01-01', activityIds: [], doneIds: [], bonusGiven: false });
    }
    await deleteProfileData('a');
    for (const s of ['profiles', 'settings', 'skills', 'reviews', 'logs', 'island', 'usage', 'plans'] as const) {
      const rows = (await all(s)) as { profileId?: string; id?: string }[];
      expect(rows.length, s).toBe(1);
      expect(rows[0].profileId ?? rows[0].id).toMatch(/b$/);
    }
  });

  it('defaultSettings gives 30 min, all areas on, rate 0.9, music on', () => {
    const s = defaultSettings('a');
    expect(s.dailyLimitMin).toBe(30);
    expect(s.voiceRate).toBe(0.9);
    expect(s.music).toBe(true);
    expect(Object.keys(s.areasEnabled)).toHaveLength(10);
    expect(Object.values(s.areasEnabled).every(Boolean)).toBe(true);
  });
});


