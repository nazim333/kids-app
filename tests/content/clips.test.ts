/// <reference types="node" />
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLIP_IDS } from '../../src/content/clipIds';

const ROOT = join(__dirname, '..', '..');
const CLIP_DIR = join(ROOT, 'public', 'audio', 'clips');

interface ManifestEntry { id: string; source: string; text: string; voice: string; rate?: string }

function manifest(): ManifestEntry[] {
  return JSON.parse(readFileSync(join(ROOT, 'scripts', 'clips.manifest.json'), 'utf8')) as ManifestEntry[];
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    if (d.isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx)$/.test(d.name) ? [p] : [];
  });
}

describe('audio clips', () => {
  const ids = CLIP_IDS.map((c) => c.id);

  it('every clip id in CLIP_IDS is in the manifest (and nothing else is)', () => {
    const m = manifest();
    const mIds = m.map((e) => e.id);
    expect(new Set(mIds).size).toBe(mIds.length);
    expect([...mIds].sort()).toEqual([...ids].sort());
    for (const e of m) {
      expect(e.source, e.id).toBe('tts');
      expect(e.text, e.id).toBeTruthy();
      expect(e.voice, e.id).toMatch(/^(ar-SA|en-GB)-\w+Neural$/);
    }
  });

  it('every clip id in CLIP_IDS has a non-empty mp3 in public/audio/clips', () => {
    const missing = ids.filter((id) => {
      const p = join(CLIP_DIR, `${id}.mp3`);
      return !existsSync(p) || statSync(p).size === 0;
    });
    expect(missing).toEqual([]);
  });

  it('all clip files together stay within 6 MB', () => {
    const total = readdirSync(CLIP_DIR)
      .filter((f) => f.endsWith('.mp3'))
      .reduce((sum, f) => sum + statSync(join(CLIP_DIR, f)).size, 0);
    expect(total).toBeLessThanOrEqual(6 * 1024 * 1024);
  });

  it('every clip id written as a literal in src exists in CLIP_IDS', () => {
    const known = new Set(ids);
    const literal = /['"`]((?:ui|ar-letter|ar-sound|en-sound)-[a-z-]+)['"`]/g;
    const unknown: string[] = [];
    for (const file of sourceFiles(join(ROOT, 'src'))) {
      for (const m of readFileSync(file, 'utf8').matchAll(literal)) {
        if (!known.has(m[1])) unknown.push(`${m[1]} (${file})`);
      }
    }
    expect(unknown).toEqual([]);
  });
});
