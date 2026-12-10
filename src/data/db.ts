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

let dbPromise: Promise<IDBPDatabase<KidsDb>> | null = null;

export function openDb(): Promise<IDBPDatabase<KidsDb>> {
  dbPromise ??= openDB<KidsDb>('kids-app', 1, {
    upgrade(db) {
      for (const name of STORE_NAMES) {
        const store = db.createObjectStore(name, { keyPath: STORE_KEYS[name] }) as unknown as IDBObjectStore;
        if (name === 'reviews') store.createIndex('byDue', ['profileId', 'due']);
        if (name === 'logs') store.createIndex('byProfile', 'profileId');
      }
    },
  });
  return dbPromise;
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

