// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { all, DB_VERSION, defaultSettings, get, put, STORE_NAMES, STORE_SINCE } from '../../src/data/db';
import { exportAll, importAll, requiredStores } from '../../src/data/backup';
import { mkProfile, wipe } from './helpers';

async function bytesOf(b: Blob): Promise<number[]> {
  return Array.from(new Uint8Array(await b.arrayBuffer()));
}

describe('backup', () => {
  beforeEach(wipe);

  it('export then import into an empty db restores profiles including photo bytes', async () => {
    const photo = new Blob([new Uint8Array([1, 2, 3, 250, 255])], { type: 'image/png' });
    await put('profiles', mkProfile('a', photo));
    await put('audio', { clipId: 'c', blob: new Blob([new Uint8Array([9, 8])], { type: 'audio/mpeg' }) });
    const file = await exportAll();
    await wipe();
    expect(await all('profiles')).toHaveLength(0);
    expect(await importAll(file)).toEqual({ ok: true });
    const p = await get('profiles', 'a');
    expect(p?.photo).toBeTruthy();
    expect(p!.photo!.type).toBe('image/png');
    expect(await bytesOf(p!.photo!)).toEqual([1, 2, 3, 250, 255]);
    expect(await bytesOf((await get('audio', 'c'))!.blob)).toEqual([9, 8]);
  });

  it('import refuses a JSON without app:"kids-app" and leaves data untouched', async () => {
    await put('profiles', mkProfile('keep'));
    const r = await importAll(new Blob([JSON.stringify({ version: 1, stores: {} })]));
    expect(r).toEqual({ ok: false, reason: 'not-our-file' });
    expect((await all('profiles')).map((p) => p.id)).toEqual(['keep']);
  });

  it('import refuses truncated JSON with reason "damaged" and leaves data untouched', async () => {
    await put('profiles', mkProfile('keep'));
    const good = await (await exportAll()).text();
    const r = await importAll(new Blob([good.slice(0, good.length - 20)]));
    expect(r).toEqual({ ok: false, reason: 'damaged' });
    expect((await all('profiles')).map((p) => p.id)).toEqual(['keep']);
  });

  it('import refuses a wrong version and a malformed stores section untouched', async () => {
    await put('profiles', mkProfile('keep'));
    expect(await importAll(new Blob([JSON.stringify({ app: 'kids-app', version: 2, stores: {} })]))).toEqual({ ok: false, reason: 'bad-version' });
    expect(await importAll(new Blob([JSON.stringify({ app: 'kids-app', version: 1, stores: { profiles: 'x' } })]))).toEqual({ ok: false, reason: 'damaged' });
    expect((await all('profiles')).map((p) => p.id)).toEqual(['keep']);
  });

  it('round-trips a blob whose MIME type has parameters', async () => {
    const type = 'audio/webm;codecs=opus';
    await put('audio', { clipId: 'c', blob: new Blob([new Uint8Array([5, 6, 7])], { type }) });
    const file = await exportAll();
    await wipe();
    expect(await importAll(file)).toEqual({ ok: true });
    const b = (await get('audio', 'c'))!.blob;
    expect(b.type).toBe(type);
    expect(await bytesOf(b)).toEqual([5, 6, 7]);
  });

  async function refuses(mutate: (stores: Record<string, any>) => void) {
    await put('profiles', mkProfile('keep'));
    const json = JSON.parse(await (await exportAll()).text());
    mutate(json.stores);
    const r = await importAll(new Blob([JSON.stringify(json)]));
    expect(r).toEqual({ ok: false, reason: 'damaged' });
    expect((await all('profiles')).map((p) => p.id)).toEqual(['keep']);
  }

  it('refuses a file with missing store sections and keeps data', async () => {
    await put('profiles', mkProfile('keep'));
    const r = await importAll(new Blob([JSON.stringify({ app: 'kids-app', version: 1, stores: {} })]));
    expect(r).toEqual({ ok: false, reason: 'damaged' });
    expect((await all('profiles')).map((p) => p.id)).toEqual(['keep']);
    await refuses((s) => { delete s.audio; });
  });

  it('refuses rows with missing or wrong-typed fields', async () => {
    await refuses((s) => { s.profiles = [{ id: 'x', name: 'x', photo: 'nope', grade: 1, firstLang: 'en', createdAt: 1 }]; });
    await refuses((s) => { s.settings = [{ profileId: 'x', dailyLimitMin: 30, voiceRate: 0.9, music: true, startLevels: {} }]; });
    await refuses((s) => { s.reviews = [{ profileId: 'x', itemId: 'i', box: 1, due: 20260101 }]; });
    await refuses((s) => { s.reviews = [{ profileId: 'x', itemId: 'i', box: 7, due: '2026-01-01' }]; });
  });

  it('accepts a profile gender and refuses an invalid one', async () => {
    await put('profiles', { ...mkProfile('g'), gender: 'girl' });
    const file = await exportAll();
    await wipe();
    expect(await importAll(file)).toEqual({ ok: true });
    expect((await get('profiles', 'g'))?.gender).toBe('girl');
    await wipe();
    await refuses((s) => { s.profiles = [{ ...s.profiles[0], gender: 'robot' }]; });
  });

  it('accepts a full valid settings row', async () => {
    await put('settings', defaultSettings('a'));
    const file = await exportAll();
    await wipe();
    expect(await importAll(file)).toEqual({ ok: true });
    expect((await get('settings', 'a'))?.voiceRate).toBe(0.9);
  });

  /** A backup written by hand the way a version 1 app wrote it (not by today's exportAll). */
  function version1File(overrides: Record<string, unknown> = {}): Blob {
    const areas = { arabic: true, english: false, math: true, logic: true, memory: true, write: true, color: true, quran: true, discover: true, stories: true };
    const stores: Record<string, unknown> = {
      profiles: [{ id: 'old', name: 'Old', photo: null, grade: 1, firstLang: 'ar', createdAt: 5 }],
      settings: [{ profileId: 'old', dailyLimitMin: 20, areasEnabled: areas, voiceRate: 0.8, music: true, startLevels: { 'arabic.letters': 3 } }],
      island: [{ profileId: 'old', placed: [{ pieceId: 'tree', x: 10, y: 20 }], inventory: [], stickers: [], activitiesDone: 4 }],
      skills: [{ profileId: 'old', skillId: 'arabic.letters', level: 3, upStreak: 1, downStreak: 0 }],
      reviews: [{ profileId: 'old', itemId: 'ar:ba', box: 2, due: '2026-12-01' }],
      logs: [],
      usage: [{ profileId: 'old', date: '2026-12-01', secondsUsed: 60, extraMin: 0 }],
      plans: [],
      audio: [],
      ...overrides,
    };
    return new Blob([JSON.stringify({ app: 'kids-app', version: 1, exportedAt: '2026-12-01T10:00:00.000Z', stores })]);
  }

  it('imports a version 1 backup', async () => {
    await put('profiles', mkProfile('gone'));
    expect(await importAll(version1File())).toEqual({ ok: true });
    expect((await all('profiles')).map((p) => p.id)).toEqual(['old']);
    expect((await get('settings', 'old'))?.areasEnabled.english).toBe(false);
    expect((await get('reviews', ['old', 'ar:ba']))?.box).toBe(2);
    expect((await get('island', 'old'))?.activitiesDone).toBe(4);
  });

  it('refuses a backup from a newer app version, or with no version', async () => {
    await put('profiles', mkProfile('keep'));
    for (const version of [DB_VERSION + 1, 0, 1.5, '1', undefined]) {
      const r = await importAll(new Blob([JSON.stringify({ app: 'kids-app', version, stores: {} })]));
      expect(r, String(version)).toEqual({ ok: false, reason: 'bad-version' });
    }
    expect((await all('profiles')).map((p) => p.id)).toEqual(['keep']);
  });

  it('a settings row missing an area (added after the backup) gets the default for it', async () => {
    const areas = { arabic: false, english: true, math: true, logic: true, memory: true, write: true, color: true, quran: true, discover: true };
    const settings = [{ profileId: 'old', dailyLimitMin: 20, areasEnabled: areas, voiceRate: 0.8, music: true, startLevels: {} }];
    expect(await importAll(version1File({ settings }))).toEqual({ ok: true });
    const s = await get('settings', 'old');
    expect(s?.areasEnabled.stories).toBe(true);
    expect(s?.areasEnabled.arabic).toBe(false);
    await wipe();
    await refuses((st) => { st.settings = [{ ...settings[0], areasEnabled: { ...areas, stories: 'yes' } }]; });
  });

  it('a store the file version already had must be present; one added later may be missing', async () => {
    expect(requiredStores(1)).toEqual(STORE_NAMES);
    expect(requiredStores(1, { ...STORE_SINCE, audio: 2 })).not.toContain('audio');
    // Version 1 file without its audio section: refused, data kept (a missing section never wipes data).
    await put('audio', { clipId: 'mine', blob: new Blob([new Uint8Array([1])]) });
    const noAudio = version1File();
    const json = JSON.parse(await noAudio.text());
    delete json.stores.audio;
    expect(await importAll(new Blob([JSON.stringify(json)]))).toEqual({ ok: false, reason: 'damaged' });
    expect(await all('audio')).toHaveLength(1);
    // Had the audio store come with version 2, the same version 1 file imports with audio empty.
    const saved = STORE_SINCE.audio;
    STORE_SINCE.audio = 2;
    try {
      expect(await importAll(new Blob([JSON.stringify(json)]))).toEqual({ ok: true });
      expect(await all('audio')).toHaveLength(0);
      expect((await all('profiles')).map((p) => p.id)).toEqual(['old']);
    } finally {
      STORE_SINCE.audio = saved;
    }
  });

  describe('write-phase failure', () => {
    afterEach(() => vi.restoreAllMocks());
    it('leaves existing data untouched and does not leak a rejection', async () => {
      await put('profiles', mkProfile('keep'));
      await put('settings', defaultSettings('keep'));
      const file = await exportAll();
      await put('profiles', mkProfile('extra'));
      const orig = IDBObjectStore.prototype.put;
      let n = 0;
      vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...a: [unknown, IDBValidKey?]) {
        if (++n === 2) throw new Error('boom');
        return orig.apply(this, a);
      });
      const unhandled: unknown[] = [];
      const h = (e: unknown) => unhandled.push(e);
      process.on('unhandledRejection', h);
      expect(await importAll(file)).toEqual({ ok: false, reason: 'damaged' });
      await new Promise((r) => setTimeout(r, 20));
      process.off('unhandledRejection', h);
      vi.restoreAllMocks();
      expect(unhandled).toEqual([]);
      expect((await all('profiles')).map((p) => p.id).sort()).toEqual(['extra', 'keep']);
      expect(await all('settings')).toHaveLength(1);
    });
  });});
