// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { all, defaultSettings, get, put } from '../../src/data/db';
import { exportAll, importAll } from '../../src/data/backup';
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
