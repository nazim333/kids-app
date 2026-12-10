// @vitest-environment node
import 'fake-indexeddb/auto';
import { forceCloseDatabase } from 'fake-indexeddb';
import { deleteDB, openDB, unwrap, type IDBPDatabase } from 'idb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeDb, DB_NAME, defaultSettings, get, openDb, upgradeDb, type KidsDb } from '../../src/data/db';
import { mkProfile } from './helpers';

/** A database exactly as stage 1 shipped it (version 1), made without the app's code, with some rows. */
async function makeVersion1Db(): Promise<void> {
  const db = await openDB(DB_NAME, 1, {
    upgrade(raw) {
      const keys: Record<string, string | string[]> = {
        profiles: 'id', settings: 'profileId', island: 'profileId', skills: ['profileId', 'skillId'],
        reviews: ['profileId', 'itemId'], logs: 'id', usage: ['profileId', 'date'], plans: ['profileId', 'date'], audio: 'clipId',
      };
      for (const [name, keyPath] of Object.entries(keys)) {
        const store = raw.createObjectStore(name, { keyPath });
        if (name === 'reviews') store.createIndex('byDue', ['profileId', 'due']);
        if (name === 'logs') store.createIndex('byProfile', 'profileId');
      }
    },
  });
  await db.put('profiles', mkProfile('kid'));
  await db.put('settings', defaultSettings('kid'));
  await db.put('reviews', { profileId: 'kid', itemId: 'ar:ba', box: 2, due: '2026-12-01' });
  db.close();
}

async function fresh(): Promise<void> {
  await closeDb().catch((err: unknown) => console.warn('Previous test left a failed open', err));
  await deleteDB(DB_NAME);
}

describe('database versions and reconnecting', () => {
  beforeEach(fresh);
  afterEach(() => vi.restoreAllMocks());

  it('the current code opens an existing version 1 database and keeps its data', async () => {
    await makeVersion1Db();
    expect((await get('profiles', 'kid'))?.name).toBe('kid');
    expect((await get('reviews', ['kid', 'ar:ba']))?.box).toBe(2);
  });

  it('a later version runs only its own upgrade step and keeps the data (simulated version 2)', async () => {
    await makeVersion1Db();
    await openDb(); // the app holds a connection, as on the iPad when a new version arrives
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    let v2: IDBPDatabase<KidsDb> | undefined;
    try {
      v2 = await openDB<KidsDb>(DB_NAME, 2, {
        upgrade(db, oldVersion) {
          upgradeDb(db, oldVersion); // must not try to recreate the version 1 stores
          if (oldVersion < 2) (db as unknown as IDBDatabase).createObjectStore('gallery', { keyPath: 'id' });
        },
      });
      expect(Array.from(v2.objectStoreNames)).toContain('gallery');
      expect((await v2.get('profiles', 'kid'))?.name).toBe('kid');
      expect((await v2.get('reviews', ['kid', 'ar:ba']))?.box).toBe(2);
      // The app let go of its old connection (blocking), so its next open is a new one: here it is a
      // version 1 app meeting a version 2 database, which must fail loudly, not reuse the closed copy.
      await expect(openDb()).rejects.toMatchObject({ name: 'VersionError' });
    } finally {
      v2?.close();
    }
  });

  it('a failed open is not cached: the next call opens again', async () => {
    const newer = await openDB(DB_NAME, 5);
    newer.close();
    await expect(openDb()).rejects.toMatchObject({ name: 'VersionError' });
    await deleteDB(DB_NAME);
    await expect(openDb()).resolves.toBeTruthy();
    expect(await get('profiles', 'none')).toBeUndefined();
  });

  it('a connection the browser closes is reopened on next use', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const first = await openDb();
    forceCloseDatabase(unwrap(first) as never);
    expect(errors).toHaveBeenCalled();
    const second = await openDb();
    expect(second).not.toBe(first);
    await second.put('profiles', mkProfile('after'));
    expect((await get('profiles', 'after'))?.name).toBe('after');
  });
});
