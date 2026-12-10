import { DB_VERSION, defaultSettings, openDb, STORE_KEYS, STORE_NAMES, STORE_SINCE, type StoreName } from './db';
import { AREA_IDS } from './types';

/**
 * Which backup files import, and how (the file's `version` is the database version that wrote it):
 * - A version above DB_VERSION (made by a newer app) is refused: 'bad-version'.
 * - A store the file's version already had (STORE_SINCE[store] <= version) MUST be in the file. If it
 *   is missing the file is 'damaged' and nothing changes: a missing section never wipes data silently.
 * - A store added after the file's version may be missing: it imports as empty (that version never had it).
 * - A settings row missing an area (an area added later) gets that area's default (on); every other
 *   field, and every row of every store, is still checked.
 */
export function requiredStores(fileVersion: number, since: Record<StoreName, number> = STORE_SINCE): StoreName[] {
  return STORE_NAMES.filter((s) => since[s] <= fileVersion);
}

type ImportResult = { ok: true } | { ok: false; reason: 'not-our-file' | 'bad-version' | 'damaged' };

const isBlob = (v: unknown): v is Blob =>
  typeof v === 'object' && v !== null && typeof (v as Blob).arrayBuffer === 'function' && typeof (v as Blob).type === 'string' && typeof (v as Blob).size === 'number';

function bytesToBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function encode(v: unknown): Promise<unknown> {
  if (isBlob(v)) {
    return { $blob: bytesToBase64(new Uint8Array(await v.arrayBuffer())), type: v.type };
  }
  if (Array.isArray(v)) return Promise.all(v.map(encode));
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = await encode(x);
    return out;
  }
  return v;
}

/** Throws on malformed blob data. */
function decode(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(decode);
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('$blob' in o) {
      if (typeof o.$blob !== 'string' || typeof o.type !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(o.$blob)) {
        throw new Error('bad blob');
      }
      const bin = atob(o.$blob);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: o.type });
    }
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(o)) out[k] = decode(x);
    return out;
  }
  return v;
}

export async function exportAll(): Promise<Blob> {
  const db = await openDb();
  const stores: Record<string, unknown> = {};
  for (const name of STORE_NAMES) stores[name] = await encode(await db.getAll(name));
  const json = JSON.stringify({ app: 'kids-app', version: DB_VERSION, exportedAt: new Date().toISOString(), stores });
  return new Blob([json], { type: 'application/json' });
}

type Row = Record<string, unknown>;
const str = (x: unknown) => typeof x === 'string';
const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
const bool = (x: unknown) => typeof x === 'boolean';
const obj = (x: unknown): x is Row => !!x && typeof x === 'object' && !Array.isArray(x);
const strArr = (x: unknown) => Array.isArray(x) && x.every(str);

/** Per-store checks on decoded rows. Key fields are always checked first. */
const CHECKS: Record<StoreName, (r: Row) => boolean> = {
  profiles: (r) =>
    str(r.id) && str(r.name) && (r.photo === null || isBlob(r.photo)) && r.grade === 1 &&
    (r.firstLang === 'en' || r.firstLang === 'ar') && num(r.createdAt) &&
    (r.gender === undefined || r.gender === 'boy' || r.gender === 'girl'),
  settings: (r) =>
    str(r.profileId) && num(r.dailyLimitMin) && num(r.voiceRate) && bool(r.music) && obj(r.startLevels) &&
    obj(r.areasEnabled) && AREA_IDS.every((a) => bool((r.areasEnabled as Row)[a])),
  skills: (r) => str(r.profileId) && str(r.skillId) && num(r.level) && num(r.upStreak) && num(r.downStreak),
  reviews: (r) =>
    str(r.profileId) && str(r.itemId) && [0, 1, 2, 3, 4].includes(r.box as number) && str(r.due),
  logs: (r) =>
    str(r.id) && str(r.profileId) && str(r.activityId) && str(r.area) && str(r.skillId) &&
    num(r.startedAt) && num(r.durationSec) && num(r.correct) && num(r.total) && num(r.level) &&
    (r.wrongItemIds === undefined || strArr(r.wrongItemIds)),
  island: (r) =>
    str(r.profileId) && Array.isArray(r.placed) && strArr(r.inventory) && strArr(r.stickers) && num(r.activitiesDone) &&
    r.placed.every((p) => obj(p) && str(p.pieceId) && num(p.x) && num(p.y)),
  usage: (r) => str(r.profileId) && str(r.date) && num(r.secondsUsed) && num(r.extraMin),
  plans: (r) =>
    str(r.profileId) && str(r.date) && strArr(r.activityIds) && strArr(r.doneIds) && bool(r.bonusGiven),
  audio: (r) => str(r.clipId) && isBlob(r.blob),
};

/** Fills areas a settings row does not mention (added after the backup was made) with their defaults. */
function withDefaultAreas(row: unknown): unknown {
  if (!obj(row) || !obj(row.areasEnabled)) return row;
  const defaults = defaultSettings('').areasEnabled;
  const areas: Row = { ...row.areasEnabled };
  for (const a of AREA_IDS) if (!(a in areas)) areas[a] = defaults[a];
  return { ...row, areasEnabled: areas };
}

function rowOk(row: unknown, store: StoreName): boolean {
  if (!obj(row)) return false;
  const kp = STORE_KEYS[store];
  if (!(Array.isArray(kp) ? kp : [kp]).every((k) => str(row[k]))) return false;
  return CHECKS[store](row);
}

export async function importAll(file: Blob): Promise<ImportResult> {
  // Phase 1: validate everything; nothing is touched until this passes.
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    return { ok: false, reason: 'damaged' };
  }
  if (!obj(data) || data.app !== 'kids-app') return { ok: false, reason: 'not-our-file' };
  const version = data.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1 || version > DB_VERSION) {
    return { ok: false, reason: 'bad-version' };
  }
  if (!obj(data.stores)) return { ok: false, reason: 'damaged' };

  const required = new Set(requiredStores(version));
  const decoded = {} as Record<StoreName, unknown[]>;
  try {
    for (const name of STORE_NAMES) {
      let rows = data.stores[name];
      if (rows === undefined && !required.has(name)) rows = []; // added after this file was made
      if (!Array.isArray(rows)) return { ok: false, reason: 'damaged' };
      let dec = rows.map(decode);
      if (name === 'settings') dec = dec.map(withDefaultAreas);
      if (!dec.every((r) => rowOk(r, name))) return { ok: false, reason: 'damaged' };
      decoded[name] = dec;
    }
  } catch {
    return { ok: false, reason: 'damaged' };
  }

  // Phase 2: clear and write every store in one transaction (all-or-nothing).
  const db = await openDb();
  const tx = db.transaction(STORE_NAMES, 'readwrite');
  const done = tx.done.then(() => true, () => false);
  try {
    for (const name of STORE_NAMES) {
      const store = tx.objectStore(name);
      await store.clear();
      for (const row of decoded[name]) await store.put(row as never);
    }
  } catch {
    try { tx.abort(); } catch { /* already finished */ }
    await done;
    return { ok: false, reason: 'damaged' };
  }
  return (await done) ? { ok: true } : { ok: false, reason: 'damaged' };
}
