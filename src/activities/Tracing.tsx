import { useEffect, useRef, useState } from 'preact/hooks';
import { type LetterBoxes, letterById, unlockedLetterIds } from '../content/arabicLetters';
import { ARABIC_STROKES } from '../content/strokes/arabic';
import { DIGIT_STROKES } from '../content/strokes/digits';
import { LATIN_STROKES } from '../content/strokes/latin';
import { GLYPH_FONT, type Script, type StrokeGlyph } from '../content/strokes/types';
import { all, get } from '../data/db';
import type { Gender } from '../data/types';
import { GlyphArt, glyphChar } from '../ui/GlyphArt';
import { LoadError } from '../ui/LoadError';
import { atMost, instruction, nameClip, nameEn, praise, Progress, ReplayButton, useVoice, type Utt } from './arabicKit';
import { type Pt, levelRule, scoreFreeWrite, scoreStroke, strokeLength, strokePasses } from './tracingScore';
import type { ActivityProps, ActivityResult } from './types';

export const TRACE_MAX_LEVEL = 5;
/** Glyphs traced in one run (tracing with a finger is slow work for a 6-year-old). */
export const TRACE_ITEMS_PER_RUN = 2;
/** After this many tries a stroke is shown done, so a child is never stuck (the glyph then counts as missed). */
const MAX_TRIES = 3;
/** A glyph still counts as right if no stroke needed more than this many tries. */
const TRIES_FOR_RIGHT = 2;
/** Touches shorter than this (box units) are taps, not strokes. */
const MIN_STROKE = 4;
/** A tap this close to a dot hits it. */
const DOT_HIT = 12;
/** The free-writing try is judged from this level (levels 1–2 just praise it). */
export const FREE_SCORED_FROM = 3;

/** Review / result item ids: tracing has its own, so it never moves the letter-recognition boxes (`ar:`). */
export const TRACE_PREFIX: Record<Script, string> = { arabic: 'trace-ar:', latin: 'trace-en:', digits: 'trace-d:' };
const DATA: Record<Script, StrokeGlyph[]> = { arabic: ARABIC_STROKES, latin: LATIN_STROKES, digits: DIGIT_STROKES };

const LOWER = [...'abcdefghijklmnopqrstuvwxyz'];
const UPPER = LOWER.map((c) => c.toUpperCase());
/** Children learn 1 to 9 first, then 0. */
const DIGIT_ORDER = [...'1234567890'];

type Boxes = Map<string, number>;
const traceBox = (boxes: Boxes, id: string) => boxes.get(id) ?? -1;

/** Least-traced first (never traced before all), ties kept in `order`. */
function leastTraced(order: string[], boxes: Boxes, n: number): string[] {
  return order
    .map((id, i) => ({ id, i }))
    .sort((a, b) => traceBox(boxes, a.id) - traceBox(boxes, b.id) || a.i - b.i)
    .slice(0, n)
    .map((x) => x.id);
}

/**
 * Arabic letters to trace: the letters open in the Arabic lessons, the newest first among the least
 * traced; alif and ba while fewer than two are open.
 */
export function pickArabicTrace(letterBoxes: LetterBoxes, traceBoxes: Boxes, n = TRACE_ITEMS_PER_RUN): string[] {
  const open = unlockedLetterIds(letterBoxes);
  if (open.length < 2) return ['alif', 'ba'].slice(0, n);
  return leastTraced([...open].reverse(), traceBoxes, n);
}

/** Latin letters by level: lowercase at levels 1–2, capitals at 3–4, both at 5. */
export function latinForLevel(level: number): string[] {
  if (level <= 2) return LOWER;
  if (level <= 4) return UPPER;
  return [...LOWER, ...UPPER];
}

export function pickLatinTrace(level: number, traceBoxes: Boxes, n = TRACE_ITEMS_PER_RUN): string[] {
  return leastTraced(latinForLevel(level), traceBoxes, n);
}

export function pickDigitTrace(traceBoxes: Boxes, n = TRACE_ITEMS_PER_RUN): string[] {
  return leastTraced(DIGIT_ORDER, traceBoxes, n);
}

interface TraceSetup { rate: number; gender?: Gender; letterBoxes: LetterBoxes; traceBoxes: Boxes }

async function loadTraceSetup(profileId: string, script: Script): Promise<TraceSetup> {
  const [settings, reviews, profile] = await Promise.all([get('settings', profileId), all('reviews'), get('profiles', profileId)]);
  const mine = reviews.filter((r) => r.profileId === profileId);
  const boxesFor = (prefix: string): Boxes =>
    new Map(mine.filter((r) => r.itemId.startsWith(prefix)).map((r) => [r.itemId.slice(prefix.length), r.box]));
  return { rate: settings?.voiceRate ?? 0.9, gender: profile?.gender, letterBoxes: boxesFor('ar:'), traceBoxes: boxesFor(TRACE_PREFIX[script]) };
}

/** What to call the glyph out loud. */
function glyphName(script: Script, id: string): { intro: Utt[]; short: Utt[] } {
  if (script === 'arabic') {
    const l = letterById(id)!;
    return { intro: [{ text: `Trace the letter ${nameEn(l)}.`, lang: 'en' }, nameClip(l)], short: [{ text: nameEn(l), lang: 'en' }, nameClip(l)] };
  }
  if (script === 'digits') return { intro: [{ text: `Trace the number ${id}.`, lang: 'en' }], short: [{ text: `the number ${id}`, lang: 'en' }] };
  const capital = id !== id.toLowerCase();
  const said = capital ? `capital ${id}` : `small ${id}`;
  return { intro: [{ text: `Trace ${said}.`, lang: 'en' }], short: [{ text: said, lang: 'en' }] };
}

function introUtts(script: Script, id: string, level: number, g?: Gender): Utt[] {
  const { intro } = glyphName(script, id);
  const start: Utt = { text: 'Start at the green dot.', lang: 'en' };
  if (script !== 'arabic') return [...intro, start];
  // Arabic: from level 3 the gendered "write!" first, then the English, the letter's Arabic name, the start hint.
  const [first, ...rest] = intro;
  return [...instruction(level, 'write', first.text, g), ...rest, start];
}

const praiseUtts = (script: Script, level: number, g?: Gender): Utt[] =>
  script === 'arabic' ? praise(level, g) : praise(1);

interface Item { itemId: string; id: string; glyph: StrokeGlyph }

function itemsFor(script: Script, ids: string[]): Item[] {
  const out: Item[] = [];
  for (const id of ids) {
    const glyph = DATA[script].find((g) => g.id === id);
    if (!glyph) {
      console.error(`No stroke data for ${script} glyph "${id}"`);
      continue;
    }
    out.push({ itemId: `${TRACE_PREFIX[script]}${id}`, id, glyph });
  }
  return out;
}

type Phase =
  | { k: 'trace'; stroke: number }
  | { k: 'dots'; tapped: number[] }
  | { k: 'free' }
  | { k: 'end' };

const pathD = (pts: Pt[]) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]},${p[1]}`).join(' ');
const polyPoints = (pts: Pt[]) => pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

const INK = '#2a9d8f';
const GUIDE = '#b8a88a';
const BOX_SIZE = 'min(92vw, calc(100vh - 210px), 760px)';

/**
 * The 0..100 drawing box. Follows only the first finger on it (a second finger is ignored);
 * a finished touch is reported with its points in box units.
 */
function TraceBox({ script, item, phase, demo, accepted, fading, fadeKey, freeInk, onTouch }: {
  script: Script; item: Item; phase: Phase; demo: number; accepted: Pt[][]; fading: Pt[] | null; fadeKey: number;
  freeInk: Pt[][]; onTouch(points: Pt[]): void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const live = useRef<SVGPolylineElement>(null);
  const active = useRef<number | null>(null);
  const pts = useRef<Pt[]>([]);

  const toBox = (e: PointerEvent): Pt | null => {
    const r = svg.current?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) return null;
    const clamp = (v: number) => Math.max(0, Math.min(100, v));
    return [clamp(((e.clientX - r.left) / r.width) * 100), clamp(((e.clientY - r.top) / r.height) * 100)];
  };
  const drawLive = () => live.current?.setAttribute('points', polyPoints(pts.current));

  const down = (e: PointerEvent) => {
    if (active.current !== null) return; // a second finger
    const p = toBox(e);
    if (!p) return;
    e.preventDefault();
    active.current = e.pointerId;
    try {
      svg.current?.setPointerCapture(e.pointerId);
    } catch (err) {
      console.warn('Could not capture the finger on the tracing box', err);
    }
    pts.current = [p];
    drawLive();
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== active.current) return;
    const p = toBox(e);
    if (!p) return;
    const last = pts.current[pts.current.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.4) return;
    pts.current.push(p);
    drawLive();
  };
  /**
   * The finger's stroke ends on pointerup, and also when the box loses it: pointercancel (thrown away),
   * lost capture or leaving the box (kept), so a missed pointerup can never leave the box stuck on a
   * finger that is gone.
   */
  const end = (e: PointerEvent, keep: boolean) => {
    if (e.pointerId !== active.current) return;
    active.current = null;
    const drawn = pts.current;
    pts.current = [];
    drawLive();
    if (keep && drawn.length > 0) onTouch(drawn);
  };

  const { glyph } = item;
  const f = GLYPH_FONT[script];
  const current = phase.k === 'trace' ? glyph.strokes[phase.stroke] : undefined;
  return (
    <svg ref={svg} data-trace-box viewBox="0 0 100 100"
      onPointerDown={down} onPointerMove={move} onPointerUp={(e) => end(e, true)} onPointerCancel={(e) => end(e, false)}
      onLostPointerCapture={(e) => end(e, true)} onPointerLeave={(e) => end(e, true)}
      style={{ width: BOX_SIZE, height: BOX_SIZE, minWidth: '280px', minHeight: '280px', touchAction: 'none', display: 'block', background: '#fff', borderRadius: '24px', border: '5px solid #ffb703' }}>
      <defs>
        <marker id="trace-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3" markerHeight="3" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill="#f4a261" />
        </marker>
      </defs>
      <line x1={4} y1={f.baseline} x2={96} y2={f.baseline} stroke="#f1e3c8" stroke-width={0.6} />
      {phase.k !== 'free' && <GlyphArt script={script} id={item.id} fill="#ddd0b8" />}
      {phase.k !== 'free' && accepted.map((a, i) => (
        <polyline key={`a${i}`} data-accepted={i} points={polyPoints(a)} fill="none" stroke={INK} stroke-width={5}
          stroke-linecap="round" stroke-linejoin="round" />
      ))}
      {current && (
        <g data-guide={phase.k === 'trace' ? phase.stroke : undefined}>
          <path d={pathD(current.points)} fill="none" stroke={GUIDE} stroke-width={1.6} stroke-dasharray="3 3"
            stroke-linecap="round" marker-end="url(#trace-arrow)" />
          <path key={`demo-${demo}`} class="trace-demo" data-demo={demo} d={pathD(current.points)} pathLength={100}
            fill="none" stroke="#f4a261" stroke-width={3} stroke-linecap="round" stroke-linejoin="round" />
          <circle data-start-dot class="trace-pulse" cx={current.points[0][0]} cy={current.points[0][1]} r={4.5} fill="#52b788" />
        </g>
      )}
      {phase.k === 'dots' && glyph.dots?.map((d, i) => (
        <circle key={`d${i}`} data-dot={i} data-tapped={phase.tapped.includes(i) ? '1' : undefined}
          class={phase.tapped.includes(i) ? undefined : 'trace-pulse'} cx={d[0]} cy={d[1]} r={4.5}
          fill={phase.tapped.includes(i) ? INK : '#fff'} stroke={phase.tapped.includes(i) ? INK : '#f4a261'} stroke-width={1.5} />
      ))}
      {phase.k === 'free' && freeInk.map((s, i) => (strokeLength(s) < MIN_STROKE
        ? <circle key={`f${i}`} cx={s[0][0]} cy={s[0][1]} r={2.6} fill={INK} />
        : <polyline key={`f${i}`} points={polyPoints(s)} fill="none" stroke={INK} stroke-width={5} stroke-linecap="round" stroke-linejoin="round" />
      ))}
      {fading && (
        <polyline key={`fade-${fadeKey}`} class="trace-fade" points={polyPoints(fading)} fill="none" stroke="#adb5bd" stroke-width={5}
          stroke-linecap="round" stroke-linejoin="round" />
      )}
      <polyline ref={live} data-live points="" fill="none" stroke={INK} stroke-width={5} stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}

/**
 * Finger tracing of one script. For each glyph: the glyph in its font, faded, with the current stroke's
 * guide, a green start dot and an animated line showing the way; the child traces stroke by stroke (a
 * stroke that misses fades away and the demo plays again), then taps the dots, then writes the glyph once
 * with no guide (judged from level 3). Reports `trace-ar:<id>` / `trace-en:<char>` / `trace-d:<n>`.
 */
export function Tracing({ script, profileId, level, reviewItemIds, onDone }: ActivityProps & { script: Script }) {
  const [setup, setSetup] = useState<TraceSetup | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const play = useVoice(setup?.rate ?? 0.9);
  const [items, setItems] = useState<Item[] | null>(null);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>({ k: 'trace', stroke: 0 });
  const [accepted, setAccepted] = useState<Pt[][]>([]);
  const [fading, setFading] = useState<Pt[] | null>(null);
  const [fadeKey, setFadeKey] = useState(0);
  const [demo, setDemo] = useState(0);
  const [freeInk, setFreeInk] = useState<Pt[][]>([]);
  const tries = useRef<number[]>([]);
  const missed = useRef(new Set<string>());
  const finished = useRef(false);
  const review = !!reviewItemIds;

  function startItem(it: Item, before: Utt[]) {
    tries.current = it.glyph.strokes.map(() => 0);
    setAccepted([]);
    setFading(null);
    setFreeInk([]);
    setPhase({ k: 'trace', stroke: 0 });
    setDemo((d) => d + 1);
    void play([...before, ...introUtts(script, it.id, level, setup?.gender)]);
  }

  useEffect(() => {
    let alive = true;
    setFailed(false);
    loadTraceSetup(profileId, script)
      .then((s) => alive && setSetup(s))
      .catch((err) => {
        console.error('Could not load the tracing game', err);
        if (alive) setFailed(true);
      });
    return () => { alive = false; };
  }, [profileId, script, attempt]);

  useEffect(() => {
    if (!setup || items) return;
    let ids: string[];
    if (reviewItemIds) {
      const prefix = TRACE_PREFIX[script];
      ids = reviewItemIds.filter((id) => id.startsWith(prefix)).map((id) => id.slice(prefix.length));
      if (ids.length !== reviewItemIds.length) console.error('Unknown tracing review items', reviewItemIds);
    } else if (script === 'arabic') ids = pickArabicTrace(setup.letterBoxes, setup.traceBoxes);
    else if (script === 'latin') ids = pickLatinTrace(level, setup.traceBoxes);
    else ids = pickDigitTrace(setup.traceBoxes);
    const list = itemsFor(script, ids);
    setItems(list);
    if (list.length > 0) startItem(list[0], []);
  }, [setup]);

  const report = (list: Item[]) => {
    const r: ActivityResult = {
      correct: list.filter((it) => !missed.current.has(it.itemId)).length,
      total: list.length,
      itemResults: list.map((it) => ({ itemId: it.itemId, correct: !missed.current.has(it.itemId) })),
    };
    onDone(r);
  };

  // A warm-up asked to review nothing known ends at once.
  useEffect(() => {
    if (items && items.length === 0 && !finished.current) {
      finished.current = true;
      report(items);
    }
  }, [items]);

  if (failed) return <LoadError screen="tracing" onRetry={() => setAttempt((n) => n + 1)} />;
  if (!setup || !items) return <div data-loading />;
  const g = setup.gender;
  const item = items[index];
  if (!item) return <div data-tracing />;

  const nextItem = (before: Utt[]) => {
    const next = index + 1;
    if (next < items.length) {
      setIndex(next);
      startItem(items[next], before);
    } else {
      finished.current = true;
      setPhase({ k: 'end' });
      // Report in every case, even if the voice fails.
      void atMost(play(before), 3000)
        .catch((err) => console.error('The last words of the tracing game failed', err))
        .finally(() => report(items));
    }
  };

  /** Strokes and dots are done: praise, then the free-writing try (not in a warm-up). */
  const glyphDone = () => {
    if (review) {
      nextItem(praiseUtts(script, level, g));
      return;
    }
    setPhase({ k: 'free' });
    setFreeInk([]);
    const { short } = glyphName(script, item.id);
    void play([...praiseUtts(script, level, g), { text: 'Now write', lang: 'en' }, ...short, { text: 'all by yourself!', lang: 'en' }]);
  };

  const afterStrokes = () => {
    if (item.glyph.dots?.length) {
      setPhase({ k: 'dots', tapped: [] });
      void play([{ text: item.glyph.dots.length === 1 ? 'Now tap the dot.' : 'Now tap the dots.', lang: 'en' }]);
    } else glyphDone();
  };

  const strokeFinished = (stroke: number, ink: Pt[], ok: boolean) => {
    setAccepted((a) => [...a, ink]);
    const next = stroke + 1;
    if (next < item.glyph.strokes.length) {
      setPhase({ k: 'trace', stroke: next });
      setDemo((d) => d + 1);
      void play([{ text: ok ? 'Yes! Now the next line. Start at the green dot.' : "Let's do the next line. Start at the green dot.", lang: 'en' }]);
    } else afterStrokes();
  };

  const onTouch = (drawn: Pt[]) => {
    if (finished.current) return;
    const tap = strokeLength(drawn) < MIN_STROKE;
    if (phase.k === 'trace') {
      if (tap) return; // a touch, not a line: wait for a real stroke
      const guide = item.glyph.strokes[phase.stroke].points;
      const s = scoreStroke(guide, drawn, levelRule(level).tolerance);
      tries.current[phase.stroke] += 1;
      const n = tries.current[phase.stroke];
      if (n > TRIES_FOR_RIGHT) missed.current.add(item.itemId);
      if (strokePasses(s, level)) {
        strokeFinished(phase.stroke, drawn, true);
        return;
      }
      // Gentle: the line fades, the demo plays again.
      setFading(drawn);
      setFadeKey((k) => k + 1);
      if (n >= MAX_TRIES) {
        strokeFinished(phase.stroke, guide, false);
        return;
      }
      setDemo((d) => d + 1);
      const hint = levelRule(level).direction && !s.rightDirection && s.coverage >= 0.5
        ? 'Nice try! Start at the green dot and follow the arrow.'
        : 'Nice try! Watch, then start at the green dot.';
      void play([{ text: hint, lang: 'en' }]);
    } else if (phase.k === 'dots') {
      const p = drawn[0];
      const dots = item.glyph.dots ?? [];
      const hit = dots.findIndex((d, i) => !phase.tapped.includes(i) && Math.hypot(d[0] - p[0], d[1] - p[1]) <= DOT_HIT);
      if (hit < 0) {
        void play([{ text: 'Tap the circle.', lang: 'en' }]);
        return;
      }
      const tapped = [...phase.tapped, hit];
      setPhase({ k: 'dots', tapped });
      if (tapped.length === dots.length) glyphDone();
    } else if (phase.k === 'free') {
      setFreeInk((ink) => [...ink, drawn]);
    }
  };

  const freeDone = () => {
    if (finished.current || phase.k !== 'free' || freeInk.length === 0) return;
    const lines = freeInk.filter((s) => strokeLength(s) >= MIN_STROKE);
    let before: Utt[];
    if (level >= FREE_SCORED_FROM) {
      const ok = scoreFreeWrite(item.glyph.strokes, lines, level);
      if (!ok) missed.current.add(item.itemId);
      before = ok ? praiseUtts(script, level, g) : [{ text: 'Good try! We will practise it again.', lang: 'en' }];
    } else {
      before = praiseUtts(script, level, g);
    }
    setPhase({ k: 'end' });
    nextItem(before);
  };

  const replay = () => {
    if (phase.k === 'trace') {
      setDemo((d) => d + 1);
      void play(introUtts(script, item.id, level, g));
    } else if (phase.k === 'dots') {
      void play([{ text: 'Tap the dots.', lang: 'en' }]);
    } else if (phase.k === 'free') {
      const { short } = glyphName(script, item.id);
      void play([{ text: 'Write', lang: 'en' }, ...short, { text: 'all by yourself!', lang: 'en' }]);
    }
  };

  const char = glyphChar(script, item.id);
  const roundBtn = { width: '96px', height: '96px', borderRadius: '50%', border: '5px solid #fff', fontSize: '48px', cursor: 'pointer' };
  return (
    <div data-tracing={script} data-item={item.itemId} data-phase={phase.k}
      style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', justifyContent: 'center', alignItems: 'center' }}>
      <div data-trace-controls style={{ display: 'flex', gap: '16px', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
        <Progress n={index + 1} total={items.length} />
        <ReplayButton onClick={replay} />
        {phase.k === 'free' && (
          <>
            <div data-model aria-hidden="true" style={{ width: '120px', height: '120px', background: '#fff', borderRadius: '20px', border: '4px solid #f1e3c8' }}>
              <svg viewBox="0 0 100 100" width="112" height="112"><GlyphArt script={script} id={item.id} fill="#7f5539" /></svg>
            </div>
            <button data-clear aria-label="Start again" disabled={freeInk.length === 0} onClick={() => setFreeInk([])}
              style={{ ...roundBtn, background: '#ffb703', opacity: freeInk.length === 0 ? 0.4 : 1 }}>
              {'\u{1F9FD}'}
            </button>
            <button data-done aria-label="I'm done" disabled={freeInk.length === 0} onClick={freeDone}
              style={{ ...roundBtn, background: '#2a9d8f', opacity: freeInk.length === 0 ? 0.4 : 1 }}>
              {'✔️'}
            </button>
          </>
        )}
      </div>
      <div aria-label={`Trace ${char}`}>
        <TraceBox script={script} item={item} phase={phase} demo={demo} accepted={accepted} fading={fading} fadeKey={fadeKey}
          freeInk={freeInk} onTouch={onTouch} />
      </div>
    </div>
  );
}

export const TraceArabic = (p: ActivityProps) => <Tracing script="arabic" {...p} />;
export const TraceLatin = (p: ActivityProps) => <Tracing script="latin" {...p} />;
export const TraceDigits = (p: ActivityProps) => <Tracing script="digits" {...p} />;
