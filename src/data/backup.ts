import { openDb, STORE_KEYS, STORE_NAMES, type StoreName } from './db';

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
    const b64 = bytesToBase64(new Uint8Array(await v.arrayBuffer()));
    return { $blob: `data:${v.type};base64,${b64}` };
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
    if (typeof o.$blob === 'string') {
      const m = /^data:([^;,]*);base64,([A-Za-z0-9+/]*={0,2})$/.exec(o.$blob);
      if (!m) throw new Error('bad blob');
      const bin = atob(m[2]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: m[1] });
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
  const json = JSON.stringify({ app: 'kids-app', version: 1, exportedAt: new Date().toISOString(), stores });
  return new Blob([json], { type: 'application/json' });
}

function hasKey(row: unknown, store: StoreName): boolean {
  if (!row || typeof row !== 'object') return false;
  const kp = STORE_KEYS[store];
  return (Array.isArray(kp) ? kp : [kp]).every((k) => {
    const x = (row as Record<string, unknown>)[k];
    return typeof x === 'string' || typeof x === 'number';
  });
}

export async function importAll(file: Blob): Promise<ImportResult> {
  // Phase 1: validate everything; nothing is touched until this passes.
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    return { ok: false, reason: 'damaged' };
  }
  if (!data || typeof data !== 'object' || (data as { app?: unknown }).app !== 'kids-app') {
    return { ok: false, reason: 'not-our-file' };
  }
  const d = data as { version?: unknown; stores?: unknown };
  if (d.version !== 1) return { ok: false, reason: 'bad-version' };
  if (!d.stores || typeof d.stores !== 'object' || Array.isArray(d.stores)) return { ok: false, reason: 'damaged' };

  const decoded = {} as Record<StoreName, unknown[]>;
  try {
    for (const name of STORE_NAMES) {
      const rows = (d.stores as Record<string, unknown>)[name] ?? [];
      if (!Array.isArray(rows) || !rows.every((r) => hasKey(r, name))) return { ok: false, reason: 'damaged' };
      decoded[name] = rows.map(decode);
    }
  } catch {
    return { ok: false, reason: 'damaged' };
  }

  // Phase 2: clear and write every store in one transaction (all-or-nothing).
  const db = await openDb();
  const tx = db.transaction(STORE_NAMES, 'readwrite');
  try {
    for (const name of STORE_NAMES) {
      const store = tx.objectStore(name);
      await store.clear();
      for (const row of decoded[name]) await store.put(row as never);
    }
    await tx.done;
  } catch {
    try { tx.abort(); } catch { /* already finished */ }
    return { ok: false, reason: 'damaged' };
  }
  return { ok: true };
}
