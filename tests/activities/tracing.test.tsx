import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings, put } from '../../src/data/db';
import { mkProfile, wipe } from '../data/helpers';

const said = vi.hoisted(() => [] as { clipId?: string; text?: string; lang: string }[]);
/** A clip id whose `say` rejects (to test a voice that fails), or null. */
const voice = vi.hoisted(() => ({ failClip: null as string | null }));
vi.mock('../../src/audio/clips', () => ({
  say: vi.fn(async (x: { clipId?: string; text?: string; lang: string }) => {
    said.push(x);
    if (x.clipId && x.clipId === voice.failClip) throw new Error('no voice');
  }),
  unlockAudio: vi.fn(async () => true),
}));
vi.mock('../../src/audio/speech', () => ({
  speak: vi.fn(async (text: string, lang: string) => { said.push({ text, lang }); }),
}));

import '../../src/activities';
import { registry, type ActivityResult } from '../../src/activities/types';
import {
  latinForLevel, pickArabicTrace, pickDigitTrace, pickLatinTrace, TraceArabic, TraceDigits, TraceLatin,
} from '../../src/activities/Tracing';
import type { Pt } from '../../src/activities/tracingScore';
import { ARABIC_STROKES } from '../../src/content/strokes/arabic';
import { DIGIT_STROKES } from '../../src/content/strokes/digits';
import { LATIN_STROKES } from '../../src/content/strokes/latin';
import type { StrokeGlyph } from '../../src/content/strokes/types';
import type { ActivityProps } from '../../src/activities/types';
import type { FunctionComponent } from 'preact';

const glyph = (list: StrokeGlyph[], id: string) => list.find((g) => g.id === id)!;

beforeEach(async () => {
  await wipe();
  said.length = 0;
  voice.failClip = null;
  await put('settings', defaultSettings('p'));
  // The box is 100 px square at the page origin, so client pixels are box units.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100, x: 0, y: 0, toJSON: () => ({}),
  } as DOMRect);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function run(C: FunctionComponent<ActivityProps>, level: number, extra: { reviewItemIds?: string[] } = {}) {
  const onDone = vi.fn<(r: ActivityResult) => void>();
  const r = render(<C profileId="p" level={level} lang="en" onDone={onDone} {...extra} />);
  return { ...r, onDone };
}

const box = (c: Element) => c.querySelector('[data-trace-box]')!;

/** One finger moving through `points` (densified, like a real finger). */
function trace(c: Element, points: Pt[], pointerId = 1) {
  const el = box(c);
  fireEvent.pointerDown(el, { pointerId, clientX: points[0][0], clientY: points[0][1] });
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    for (let t = 0.25; t <= 1.0001; t += 0.25) {
      fireEvent.pointerMove(el, { pointerId, clientX: a[0] + (b[0] - a[0]) * t, clientY: a[1] + (b[1] - a[1]) * t });
    }
  }
  fireEvent.pointerUp(el, { pointerId, clientX: points[points.length - 1][0], clientY: points[points.length - 1][1] });
}

function tap(c: Element, p: Pt) {
  fireEvent.pointerDown(box(c), { pointerId: 1, clientX: p[0], clientY: p[1] });
  fireEvent.pointerUp(box(c), { pointerId: 1, clientX: p[0], clientY: p[1] });
}

async function waitItem(c: Element, itemId: string, phase = 'trace') {
  await waitFor(() => {
    const t = c.querySelector('[data-tracing]');
    expect(t?.getAttribute('data-item')).toBe(itemId);
    expect(t?.getAttribute('data-phase')).toBe(phase);
  });
}

/** Traces every stroke of the glyph exactly, then taps its dots. */
async function traceGlyph(c: Element, g: StrokeGlyph, itemId: string) {
  for (let i = 0; i < g.strokes.length; i++) {
    await waitFor(() => expect(c.querySelector(`[data-guide="${i}"]`)).not.toBeNull());
    trace(c, g.strokes[i].points);
  }
  if (g.dots?.length) {
    await waitItem(c, itemId, 'dots');
    for (const d of g.dots) tap(c, d);
  }
}

describe('tracing activities', () => {
  it('registers Arabic, Latin and digit tracing in the write area with their own review items', () => {
    expect(registry['write.trace.arabic']).toMatchObject({ area: 'write', skillId: 'write.arabic', reviewPrefix: 'trace-ar:' });
    expect(registry['write.trace.latin']).toMatchObject({ area: 'write', skillId: 'write.latin', reviewPrefix: 'trace-en:' });
    expect(registry['write.trace.digits']).toMatchObject({ area: 'write', skillId: 'write.digits', reviewPrefix: 'trace-d:' });
  });

  it('picks Arabic letters open in the lessons, least traced and newest first; alif and ba to begin with', () => {
    expect(pickArabicTrace(new Map(), new Map())).toEqual(['alif', 'ba']);
    const letters = new Map([['alif', 1], ['ba', 1]]); // alif, ba, ta are open
    expect(pickArabicTrace(letters, new Map())).toEqual(['ta', 'ba']);
    expect(pickArabicTrace(letters, new Map([['ta', 2], ['ba', 1]]))).toEqual(['alif', 'ba']);
  });

  it('picks lowercase first, then capitals by level; digits from 1', () => {
    expect(latinForLevel(1)).toContain('a');
    expect(latinForLevel(2)).not.toContain('A');
    expect(latinForLevel(3)).toEqual([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']);
    expect(latinForLevel(5)).toHaveLength(52);
    expect(pickLatinTrace(1, new Map([['a', 1]]))).toEqual(['b', 'c']);
    expect(pickDigitTrace(new Map())).toEqual(['1', '2']);
  });

  it('a child traces alif and ba (body, then the dot), writes each once, and gets trace-ar: results', async () => {
    const { container, onDone } = run(TraceArabic, 1);
    await waitItem(container, 'trace-ar:alif');
    expect(said.some((s) => s.text === 'Trace the letter Alif.')).toBe(true);
    expect(said.some((s) => s.clipId === 'ar-letter-alif' && s.lang === 'ar')).toBe(true);
    expect(said.some((s) => s.text === 'Start at the green dot.')).toBe(true);
    // The glyph is drawn as Arabic text in the Arabic font.
    const art = container.querySelector('[data-glyph-art]')!;
    expect(art.getAttribute('lang')).toBe('ar');
    expect(art.textContent).toBe('ا');
    expect(container.querySelector('[data-start-dot]')).not.toBeNull();

    await traceGlyph(container, glyph(ARABIC_STROKES, 'alif'), 'trace-ar:alif');
    await waitItem(container, 'trace-ar:alif', 'free');
    expect(container.querySelector('[data-glyph-art]')).not.toBeNull(); // only the small model card
    expect(box(container).querySelector('[data-glyph-art]')).toBeNull(); // no guide in the box
    trace(container, [[20, 10], [22, 60]]); // a free line anywhere
    fireEvent.click(container.querySelector('[data-done]')!);

    await waitItem(container, 'trace-ar:ba');
    await traceGlyph(container, glyph(ARABIC_STROKES, 'ba'), 'trace-ar:ba');
    await waitItem(container, 'trace-ar:ba', 'free');
    trace(container, [[80, 40], [20, 40]]);
    fireEvent.click(container.querySelector('[data-done]')!);

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onDone.mock.calls[0][0]).toEqual({
      correct: 2, total: 2,
      itemResults: [{ itemId: 'trace-ar:alif', correct: true }, { itemId: 'trace-ar:ba', correct: true }],
    });
    // Extra taps after the end do nothing.
    fireEvent.click(container.querySelector('[data-done]') ?? box(container));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('a missed stroke fades, the demo replays, and a second finger is ignored', async () => {
    const { container } = run(TraceDigits, 1);
    await waitItem(container, 'trace-d:1');
    const demoBefore = Number(container.querySelector('[data-demo]')!.getAttribute('data-demo'));
    said.length = 0;
    trace(container, [[90, 90], [95, 40]]); // far from the guide
    await waitFor(() => expect(container.querySelector('.trace-fade')).not.toBeNull());
    expect(Number(container.querySelector('[data-demo]')!.getAttribute('data-demo'))).toBe(demoBefore + 1);
    expect(container.querySelector('[data-guide="0"]')).not.toBeNull(); // still on the first stroke
    expect(said.some((s) => /try/i.test(s.text ?? ''))).toBe(true);

    // Finger 1 traces the stroke while finger 2 scribbles elsewhere: only finger 1 counts.
    const el = box(container);
    const pts = glyph(DIGIT_STROKES, '1').strokes[0].points;
    fireEvent.pointerDown(el, { pointerId: 1, clientX: pts[0][0], clientY: pts[0][1] });
    fireEvent.pointerDown(el, { pointerId: 2, clientX: 95, clientY: 95 });
    for (let i = 1; i < pts.length; i++) {
      fireEvent.pointerMove(el, { pointerId: 1, clientX: pts[i][0], clientY: pts[i][1] });
      fireEvent.pointerMove(el, { pointerId: 2, clientX: 5, clientY: 95 });
    }
    fireEvent.pointerUp(el, { pointerId: 2, clientX: 5, clientY: 95 });
    fireEvent.pointerUp(el, { pointerId: 1, clientX: pts[pts.length - 1][0], clientY: pts[pts.length - 1][1] });
    await waitFor(() => expect(container.querySelector('[data-guide="1"]')).not.toBeNull());
  });

  it('a finger that leaves the box or loses capture ends its stroke, so the next finger is followed', async () => {
    const { container } = run(TraceDigits, 1, { reviewItemIds: ['trace-d:4'] });
    await waitItem(container, 'trace-d:4');
    const el = box(container);
    const [s1, s2] = glyph(DIGIT_STROKES, '4').strokes.map((s) => s.points);
    // Finger 1 traces stroke 1 and slides off the box: no pointerup ever arrives.
    fireEvent.pointerDown(el, { pointerId: 1, clientX: s1[0][0], clientY: s1[0][1] });
    for (let i = 1; i < s1.length; i++) {
      for (let t = 0.25; t <= 1.0001; t += 0.25) {
        fireEvent.pointerMove(el, { pointerId: 1, clientX: s1[i - 1][0] + (s1[i][0] - s1[i - 1][0]) * t, clientY: s1[i - 1][1] + (s1[i][1] - s1[i - 1][1]) * t });
      }
    }
    fireEvent.pointerLeave(el, { pointerId: 1, clientX: s1[s1.length - 1][0], clientY: s1[s1.length - 1][1] });
    await waitFor(() => expect(container.querySelector('[data-guide="1"]')).not.toBeNull()); // stroke 1 was scored
    // Finger 2 draws stroke 2 and the capture is lost before any pointerup: the stroke still ends.
    fireEvent.pointerDown(el, { pointerId: 2, clientX: s2[0][0], clientY: s2[0][1] });
    for (let y = s2[0][1]; y <= s2[1][1]; y += 4) fireEvent.pointerMove(el, { pointerId: 2, clientX: s2[0][0], clientY: y });
    fireEvent.pointerMove(el, { pointerId: 2, clientX: s2[1][0], clientY: s2[1][1] });
    fireEvent.lostPointerCapture(el, { pointerId: 2 });
    await waitFor(() => expect(container.querySelector('[data-tracing]')?.getAttribute('data-phase')).toBe('end'));
  });

  it('a new finger is followed after a cancelled touch', async () => {
    const { container } = run(TraceDigits, 1, { reviewItemIds: ['trace-d:7'] });
    await waitItem(container, 'trace-d:7');
    const el = box(container);
    fireEvent.pointerDown(el, { pointerId: 5, clientX: 31, clientY: 13 });
    fireEvent.pointerCancel(el, { pointerId: 5 });
    trace(container, glyph(DIGIT_STROKES, '7').strokes[0].points, 6);
    await waitFor(() => expect(container.querySelector('[data-tracing]')?.getAttribute('data-phase')).toBe('end'));
  });

  it('reports the run even when the last words cannot be said', async () => {
    voice.failClip = 'ui-well-done';
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container, onDone } = run(TraceDigits, 1, { reviewItemIds: ['trace-d:7'] });
    await waitItem(container, 'trace-d:7');
    trace(container, glyph(DIGIT_STROKES, '7').strokes[0].points);
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onDone.mock.calls[0][0].itemResults).toEqual([{ itemId: 'trace-d:7', correct: true }]);
    expect(err).toHaveBeenCalledWith('The last words of the tracing game failed', expect.any(Error));
  });

  it('after three misses the stroke is done for the child and the glyph counts as missed', async () => {
    const { container, onDone } = run(TraceDigits, 1, { reviewItemIds: ['trace-d:7'] });
    await waitItem(container, 'trace-d:7');
    for (let i = 0; i < 3; i++) trace(container, [[5, 95], [10, 60]]);
    // A warm-up has no free writing: it ends after the strokes.
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onDone.mock.calls[0][0]).toEqual({ correct: 0, total: 1, itemResults: [{ itemId: 'trace-d:7', correct: false }] });
  });

  it('direction counts from level 2: a stroke traced backwards is not accepted', async () => {
    const { container } = run(TraceDigits, 2, { reviewItemIds: ['trace-d:7'] });
    await waitItem(container, 'trace-d:7');
    said.length = 0;
    trace(container, [...glyph(DIGIT_STROKES, '7').strokes[0].points].reverse());
    await waitFor(() => expect(said.some((s) => /follow the arrow/.test(s.text ?? ''))).toBe(true));
    expect(container.querySelector('[data-guide="0"]')).not.toBeNull();
  });

  it('Latin at level 3 traces capitals, and from level 3 the free writing is judged', async () => {
    const { container, onDone } = run(TraceLatin, 3);
    await waitItem(container, 'trace-en:A');
    expect(said.some((s) => s.text === 'Trace capital A.')).toBe(true);
    await traceGlyph(container, glyph(LATIN_STROKES, 'A'), 'trace-en:A');
    await waitItem(container, 'trace-en:A', 'free');
    // A good copy, half size: passes.
    for (const s of glyph(LATIN_STROKES, 'A').strokes) trace(container, s.points.map(([x, y]): Pt => [x / 2 + 20, y / 2 + 20]));
    fireEvent.click(container.querySelector('[data-done]')!);
    await waitItem(container, 'trace-en:B');
    await traceGlyph(container, glyph(LATIN_STROKES, 'B'), 'trace-en:B');
    await waitItem(container, 'trace-en:B', 'free');
    // A scribble that is not a B: the try is praised gently but counts as missed.
    trace(container, [[10, 10], [90, 90]]);
    fireEvent.click(container.querySelector('[data-done]')!);
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onDone.mock.calls[0][0].itemResults).toEqual([
      { itemId: 'trace-en:A', correct: true }, { itemId: 'trace-en:B', correct: false },
    ]);
  });

  it('says the gendered Arabic "write!" from level 3', async () => {
    await put('profiles', { ...mkProfile('p'), gender: 'girl' });
    const { container } = run(TraceArabic, 3);
    await waitItem(container, 'trace-ar:alif');
    expect(said.some((s) => s.text === 'اُكْتُبِي' && s.lang === 'ar')).toBe(true);
    expect(said.some((s) => s.text === 'Write! Trace the letter Alif.')).toBe(true);
  });
});
