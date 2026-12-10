// Generates public/audio/clips/<id>.mp3 for every entry in scripts/clips.manifest.json with Microsoft Edge
// neural text-to-speech (the Python `edge-tts` package: `python -m pip install --user edge-tts`).
// Only the clip texts (letters, syllables, short phrases) are sent to the voice service.
//
//   node scripts/build-clips.mjs                 build missing clips
//   node scripts/build-clips.mjs --force         rebuild every clip
//   node scripts/build-clips.mjs --only a,b      (re)build just these ids (implies --force for them)
//
// Each clip is trimmed of the voice service's leading/trailing silence (whole MP3 frames, no re-encoding).
// Suspicious lengths are flagged; a flagged clip is retried with the entry's `alt` texts/voices and the best
// candidate is kept. Writes scripts/clips.report.json and the clip entry in src/content/credits.ts.
// Set PYTHON to choose the Python executable (default `python`).
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { mp3Duration, trimFrames, voicedSpan } from './mp3tools.mjs';

const run = promisify(execFile);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = join(ROOT, 'scripts', 'clips.manifest.json');
const REPORT = join(ROOT, 'scripts', 'clips.report.json');
const OUT_DIR = join(ROOT, 'public', 'audio', 'clips');
const CREDITS = join(ROOT, 'src', 'content', 'credits.ts');
const CONCURRENCY = 4;
const RETRIES = 3;
const PYTHON = process.env.PYTHON || 'python';

const args = process.argv.slice(2);
const force = args.includes('--force');
const onlyArg = args.indexOf('--only');
const only = onlyArg >= 0 ? new Set((args[onlyArg + 1] ?? '').split(',').filter(Boolean)) : null;
if (onlyArg >= 0 && !only?.size) throw new Error('--only needs a comma-separated list of clip ids');

/** Allowed clip length (seconds, after trimming) and minimum voiced length, by clip kind. */
function limits(id) {
  if (id.startsWith('ar-sound-') || id.startsWith('en-sound-')) return { max: 1.2, min: 0.15 };
  if (id.startsWith('ar-letter-')) return { max: 2.0, min: 0.15 };
  return { max: 3.0, min: 0.15 };
}

/**
 * A one-vowel syllable (بَ) whose voice lasts at least this share of its letter name (بَاء) may have been
 * read as the name. Sukun clips have two sounds (أَبْ), so they are not compared.
 */
const NAME_RATIO = 0.9;
const SYLLABLE = /^ar-sound-(.+)-(a|i|u)$/;
const nameIdOf = (id) => {
  const m = SYLLABLE.exec(id);
  return m ? `ar-letter-${m[1]}` : undefined;
};

function flagsFor(id, seconds, voiced, nameVoiced) {
  const { max, min } = limits(id);
  const flags = [];
  if (seconds > max) flags.push(`long (${seconds.toFixed(2)} s > ${max} s)`);
  if (voiced < min) flags.push(`short (voice ${voiced.toFixed(2)} s < ${min} s)`);
  if (nameVoiced && voiced >= NAME_RATIO * nameVoiced) {
    flags.push(`as long as the letter name (voice ${voiced.toFixed(2)} s vs ${nameVoiced.toFixed(2)} s)`);
  }
  return flags;
}

/** How far outside the allowed range a candidate is (0 = fine). */
function badness(id, seconds, voiced, nameVoiced) {
  const { max, min } = limits(id);
  const nameExcess = nameVoiced ? Math.max(0, voiced - NAME_RATIO * nameVoiced + 0.001) : 0;
  return Math.max(0, seconds - max) + Math.max(0, min - voiced) + nameExcess;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One edge-tts call, retried on failure. Returns the raw mp3 bytes. */
async function tts(text, voice, rate, tmp) {
  const cmd = ['-m', 'edge_tts', '--voice', voice, '--text', text, '--write-media', tmp];
  if (rate) cmd.push(`--rate=${rate}`);
  let lastErr;
  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    try {
      rmSync(tmp, { force: true });
      await run(PYTHON, cmd, { windowsHide: true, timeout: 60_000 });
      const buf = readFileSync(tmp);
      if (buf.length === 0) throw new Error('edge-tts wrote an empty file');
      return buf;
    } catch (err) {
      lastErr = err;
      console.warn(`  edge-tts failed (attempt ${attempt}/${RETRIES}) for "${text}" [${voice}]: ${err.message}`);
      await sleep(1000 * attempt);
    }
  }
  throw new Error(`edge-tts failed ${RETRIES} times for "${text}" [${voice}]: ${lastErr?.message}`);
}

/** Writes a file, retrying a few times if Windows briefly locks it (EBUSY/EPERM from a scanner or indexer). */
async function writeWithRetry(file, data) {
  for (let attempt = 1; ; attempt++) {
    try {
      writeFileSync(file, data);
      return;
    } catch (err) {
      if (attempt >= RETRIES || !['EBUSY', 'EPERM'].includes(err.code)) throw err;
      console.warn(`  ${file} is locked (${err.code}), retrying`);
      await sleep(500 * attempt);
    }
  }
}

/** Generates every candidate until one passes the checks; keeps the best. */
async function build(entry, nameVoiced) {
  const candidates = [{ text: entry.text, voice: entry.voice }, ...(entry.alt ?? [])];
  const tmp = join(tmpdir(), `clip-${process.pid}-${entry.id}.mp3`);
  let best;
  const tried = [];
  try {
    for (const c of candidates) {
      const raw = await tts(c.text, c.voice, entry.rate, tmp);
      const span = await voicedSpan(raw);
      if (span.voiced === 0) throw new Error(`"${c.text}" [${c.voice}] came back silent`);
      const mp3 = trimFrames(raw, span);
      const seconds = mp3Duration(mp3);
      const score = badness(entry.id, seconds, span.voiced, nameVoiced);
      tried.push({ text: c.text, voice: c.voice, seconds: round(seconds), voiced: round(span.voiced) });
      if (!best || score < best.score) best = { ...c, mp3, seconds, voiced: span.voiced, score };
      if (score === 0) break;
    }
  } finally {
    rmSync(tmp, { force: true });
  }
  await writeWithRetry(join(OUT_DIR, `${entry.id}.mp3`), best.mp3);
  return {
    id: entry.id, text: best.text, voice: best.voice, ...(entry.rate ? { rate: entry.rate } : {}),
    seconds: round(best.seconds), voiced: round(best.voiced), bytes: best.mp3.length,
    flags: flagsFor(entry.id, best.seconds, best.voiced, nameVoiced), ...(tried.length > 1 ? { tried } : {}),
  };
}

/** Re-measures a clip that is already on disk (kept from an earlier run). */
async function measure(entry, previous) {
  const mp3 = readFileSync(join(OUT_DIR, `${entry.id}.mp3`));
  const seconds = mp3Duration(mp3);
  const { voiced } = await voicedSpan(mp3);
  return {
    ...(previous ?? { id: entry.id, text: entry.text, voice: entry.voice, ...(entry.rate ? { rate: entry.rate } : {}) }),
    seconds: round(seconds), voiced: round(voiced), bytes: mp3.length, flags: flagsFor(entry.id, seconds, voiced),
  };
}

const round = (n) => Math.round(n * 1000) / 1000;

const CLIP_CREDIT_START = '  // <generated by scripts/build-clips.mjs>';
const CLIP_CREDIT_END = '  // </generated by scripts/build-clips.mjs>';

/** Adds or replaces the clip credit inside CREDITS, keeping every other entry. */
function writeCredits(voices) {
  const src = readFileSync(CREDITS, 'utf8');
  const block = [
    CLIP_CREDIT_START,
    '  {',
    "    what: 'Letter and sound clips',",
    `    author: 'Generated with Microsoft Edge neural text-to-speech (voices ${voices.join(', ')})',`,
    "    licence: 'Generated for this family\\'s personal use (no outside recordings)',",
    '  },',
    CLIP_CREDIT_END,
  ].join('\n');
  let next;
  const a = src.indexOf(CLIP_CREDIT_START);
  if (a >= 0) {
    const b = src.indexOf(CLIP_CREDIT_END, a);
    if (b < 0) throw new Error(`credits.ts has the start marker but not the end marker`);
    next = src.slice(0, a) + block + src.slice(b + CLIP_CREDIT_END.length);
  } else {
    const end = src.lastIndexOf('];');
    if (end < 0) throw new Error('credits.ts: could not find the end of the CREDITS array');
    next = `${src.slice(0, end)}${block}\n${src.slice(end)}`;
  }
  if (next !== src) writeFileSync(CREDITS, next.endsWith('\n') ? next : `${next}\n`, 'utf8');
}

/** Runs `fn` over `items`, CONCURRENCY at a time; failures are logged and their ids collected. */
async function pool(items, fn, failures, idOf = (x) => x.id) {
  const queue = [...items];
  async function worker() {
    for (let item = queue.shift(); item; item = queue.shift()) {
      try {
        await fn(item);
      } catch (err) {
        console.error(`${idOf(item)}: FAILED: ${err.message}`);
        failures.push(idOf(item));
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
}

async function main() {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const ids = new Set(manifest.map((e) => e.id));
  if (ids.size !== manifest.length) throw new Error('Duplicate ids in clips.manifest.json');
  if (only) for (const id of only) if (!ids.has(id)) throw new Error(`--only: unknown clip id "${id}"`);
  const previous = new Map(existsSync(REPORT) ? JSON.parse(readFileSync(REPORT, 'utf8')).clips.map((c) => [c.id, c]) : []);
  mkdirSync(OUT_DIR, { recursive: true });

  const results = new Map();
  const failures = [];
  const missing = [];
  const rebuilt = new Set();
  const log = (r) => console.log(`${r.id}: ${r.seconds}s "${r.text}"${r.flags.length ? `  FLAG ${r.flags.join(', ')}` : ''}`);

  // Pass 1: build what is missing (or asked for), measure the rest.
  await pool(manifest, async (entry) => {
    const file = join(OUT_DIR, `${entry.id}.mp3`);
    const rebuild = only ? only.has(entry.id) : force || !existsSync(file);
    if (!rebuild && !existsSync(file)) {
      missing.push(entry.id); // only with --only: not asked for
    } else if (rebuild) {
      const r = await build(entry);
      rebuilt.add(entry.id);
      log(r);
      results.set(entry.id, r);
    } else {
      results.set(entry.id, await measure(entry, previous.get(entry.id)));
    }
  }, failures);

  // Pass 2: compare one-vowel syllables with their letter name; retry the ones built now that look like the name.
  const retry = [];
  for (const entry of manifest) {
    const r = results.get(entry.id);
    const nameVoiced = results.get(nameIdOf(entry.id) ?? '')?.voiced;
    if (!r || !nameVoiced) continue;
    r.flags = flagsFor(entry.id, r.seconds, r.voiced, nameVoiced);
    if (r.flags.length && rebuilt.has(entry.id)) retry.push({ entry, nameVoiced });
  }
  if (retry.length) console.log(`\nRetrying ${retry.length} syllable(s) that are as long as their letter name:`);
  await pool(retry, async ({ entry, nameVoiced }) => {
    const r = await build(entry, nameVoiced);
    log(r);
    results.set(entry.id, r);
  }, failures, (x) => x.entry.id);
  const built = rebuilt.size;

  const clips = manifest.filter((e) => results.has(e.id)).map((e) => results.get(e.id));
  const totalBytes = clips.reduce((s, c) => s + c.bytes, 0);
  const flagged = clips.filter((c) => c.flags.length);
  writeFileSync(REPORT, `${JSON.stringify({ count: clips.length, totalBytes, flagged: flagged.map((c) => c.id), clips }, null, 2)}\n`, 'utf8');
  if (failures.length === 0 && missing.length === 0) writeCredits([...new Set(clips.map((c) => c.voice))].sort());

  console.log(`\nBuilt ${built}, ${clips.length} clips, ${(totalBytes / 1024 / 1024).toFixed(2)} MB total.`);
  if (flagged.length) {
    console.log('Flagged (check by ear on /#/dev/clips):');
    for (const c of flagged) console.log(`  ${c.id}  "${c.text}"  ${c.flags.join(', ')}`);
  }
  if (missing.length) console.warn(`${missing.length} clip(s) still missing (run without --only): ${missing.join(', ')}`);
  if (failures.length) throw new Error(`${failures.length} clip(s) failed: ${failures.join(', ')}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
