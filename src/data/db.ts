import { openDB, type DBSchema, type IDBPDatabase, type StoreNames, type StoreValue, type StoreKey } from 'idb';
import {
  AREA_IDS, type ActivityLog, type AudioOverride, type ChildSettings, type DayPlan,
  type IslandState, type Profile, type ReviewItem, type SkillState, type UsageDay,
} from './types';

export interface KidsDb extends DBSchema {
  profiles: { key: string; value: Profile };
  settings: { key: string; value: ChildSettings };
  island: { key: string; value: IslandState };
  skills: { key: [string, string]; value: SkillState };
  reviews: { key: [string, string]; value: ReviewItem; indexes: { byDue: [string, string] } };
  logs: { key: string; value: ActivityLog; indexes: { byProfile: string } };
  usage: { key: [string, string]; value: UsageDay };
  plans: { key: [string, string]; value: DayPlan };
  audio: { key: string; value: AudioOverride };
}

export type StoreName = StoreNames<KidsDb>;

/** Every store, with its key path. Shared by backup. */
export const STORE_KEYS: Record<StoreName, string | string[]> = {
  profiles: 'id',
  settings: 'profileId',
  island: 'profileId',
  skills: ['profileId', 'skillId'],
  reviews: ['profileId', 'itemId'],
  logs: 'id',
  usage: ['profileId', 'date'],
  plans: ['profileId', 'date'],
  audio: 'clipId',
};
export const STORE_NAMES = Object.keys(STORE_KEYS) as StoreName[];
/** Stores whose rows belong to a profile via `profileId`. */
const PROFILE_STORES = STORE_NAMES.filter((s) => s !== 'profiles' && s !== 'audio');

export const DB_NAME = 'kids-app';
/** The database version. Raise it by one with every change of stores or indexes (and add an upgrade step). */
export const DB_VERSION = 1;
/**
 * The database version that added each store. Backup import uses it: a file made at version N must
 * hold every store with `since <= N`; only stores added after N may be missing from it (they start empty).
 */
export const STORE_SINCE: Record<StoreName, number> = {
  profiles: 1, settings: 1, island: 1, skills: 1, reviews: 1, logs: 1, usage: 1, plans: 1, audio: 1,
};

/**
 * Brings a database at `oldVersion` up to DB_VERSION, one step per version, keeping every row.
 * Never recreate a store that exists: each step only adds what its version added.
 */
export function upgradeDb(db: IDBPDatabase<KidsDb>, oldVersion: number): void {
  if (oldVersion < 1) {
    for (const name of STORE_NAMES.filter((s) => STORE_SINCE[s] === 1)) {
      const store = db.createObjectStore(name, { keyPath: STORE_KEYS[name] }) as unknown as IDBObjectStore;
      if (name === 'reviews') store.createIndex('byDue', ['profileId', 'due']);
      if (name === 'logs') store.createIndex('byProfile', 'profileId');
    }
  }
  // Version 2 goes here, for example:
  // if (oldVersion < 2) {
  //   db.createObjectStore('gallery', { keyPath: 'id' });            // a new store (STORE_SINCE.gallery = 2)
  //   tx.objectStore('logs').createIndex('byDate', 'startedAt');     // or a new index (pass the upgrade tx in)
  // }
}

let dbPromise: Promise<IDBPDatabase<KidsDb>> | null = null;

/**
 * The shared connection, opened once. The cached promise is dropped when the open fails, when the
 * browser closes the connection abnormally, and when a newer app version (another tab or a new
 * service worker) needs to upgrade the database, so the next call opens it again.
 */
export function openDb(): Promise<IDBPDatabase<KidsDb>> {
  if (dbPromise) return dbPromise;
  const opening: Promise<IDBPDatabase<KidsDb>> = openDB<KidsDb>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion) {
      upgradeDb(db, oldVersion);
    },
    blocked(currentVersion, blockedVersion) {
      console.warn(`The database upgrade to version ${blockedVersion} waits for an older open copy (version ${currentVersion}) to close`);
    },
    blocking(currentVersion, blockedVersion) {
      // A newer version wants to upgrade (or delete) the database: let it, and reopen on the next call.
      console.warn(`Closing the database (version ${currentVersion}) so version ${blockedVersion ?? 'none'} can open it`);
      if (dbPromise === opening) dbPromise = null;
      void opening.then((db) => db.close(), () => undefined);
    },
    terminated() {
      console.error('The database connection was closed unexpectedly; it will reopen on next use');
      if (dbPromise === opening) dbPromise = null;
    },
  }).catch((err: unknown) => {
    if (dbPromise === opening) dbPromise = null;
    throw err;
  });
  dbPromise = opening;
  return opening;
}

/** Closes the shared connection (the next call to openDb opens it again). Rejects if it had failed to open. */
export async function closeDb(): Promise<void> {
  const p = dbPromise;
  dbPromise = null;
  if (p) (await p).close();
}

export async function get<S extends StoreName>(store: S, key: StoreKey<KidsDb, S>): Promise<StoreValue<KidsDb, S> | undefined> {
  return (await openDb()).get(store, key);
}
export async function put<S extends StoreName>(store: S, value: StoreValue<KidsDb, S>): Promise<void> {
  await (await openDb()).put(store, value);
}
/** Writes several rows (possibly in different stores) in one transaction: all or nothing. */
export async function putMany(entries: { store: StoreName; value: unknown }[]): Promise<void> {
  const db = await openDb();
  const names = [...new Set(entries.map((e) => e.store))];
  const tx = db.transaction(names, 'readwrite');
  for (const e of entries) void (tx.objectStore(e.store) as unknown as IDBObjectStore).put(e.value);
  await tx.done;
}
export async function del<S extends StoreName>(store: S, key: StoreKey<KidsDb, S>): Promise<void> {
  await (await openDb()).delete(store, key);
}
export async function all<S extends StoreName>(store: S): Promise<StoreValue<KidsDb, S>[]> {
  return (await openDb()).getAll(store);
}

/** Deletes one profile and all its rows in a single transaction. */
export async function deleteProfileData(profileId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(['profiles', ...PROFILE_STORES], 'readwrite');
  await tx.objectStore('profiles').delete(profileId);
  for (const name of PROFILE_STORES) {
    const store = tx.objectStore(name);
    let cursor = await store.openCursor();
    while (cursor) {
      if ((cursor.value as { profileId: string }).profileId === profileId) await cursor.delete();
      cursor = await cursor.continue();
    }
  }
  await tx.done;
}

export function defaultSettings(profileId: string): ChildSettings {
  return {
    profileId,
    dailyLimitMin: 30,
    areasEnabled: Object.fromEntries(AREA_IDS.map((a) => [a, true])) as ChildSettings['areasEnabled'],
    voiceRate: 0.9,
    music: true,
    startLevels: {},
  };
}

