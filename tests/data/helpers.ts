import { openDb } from '../../src/data/db';
import type { Profile } from '../../src/data/types';

export const mkProfile = (id: string, photo: Blob | null = null): Profile => ({
  id, name: id, photo, grade: 1, firstLang: 'en', createdAt: 1,
});

export async function wipe() {
  const db = await openDb();
  for (const s of Array.from(db.objectStoreNames)) await db.clear(s);
}
