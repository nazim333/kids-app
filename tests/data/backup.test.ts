// @vitest-environment node
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { all, get, put } from '../../src/data/db';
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
});


