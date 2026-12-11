import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings, put } from '../../src/data/db';
import { mkProfile, wipe } from '../data/helpers';

const said = vi.hoisted(() => [] as { clipId?: string; text?: string; lang: string }[]);
vi.mock('../../src/audio/clips', () => ({
  say: vi.fn(async (x: { clipId?: string; text?: string; lang: string }) => { said.push(x); }),
  unlockAudio: vi.fn(async () => true),
}));
vi.mock('../../src/audio/speech', () => ({
  speak: vi.fn(async (text: string, lang: string) => { said.push({ text, lang }); }),
}));

import '../../src/activities';
import { registry, type ActivityResult } from '../../src/activities/types';
import { SEQUENCE_ROUNDS, Sequence, makeSequence } from '../../src/activities/Sequence';
import { Pairs } from '../../src/activities/Pairs';
import { MISSING_ROUNDS, WhatsMissing } from '../../src/activities/WhatsMissing';
import { StopGo } from '../../src/activities/StopGo';
import { pairsConfig, stopGoConfig } from '../../src/activities/levels';
import { unlockedLetterIds } from '../../src/content/arabicLetters';
import { ActivityHost } from '../../src/screens/ActivityHost';

/**
 * A real macrotask turn (setImmediate is not faked; a real 0 ms timeout is ~15 ms on Windows): lets
 * IndexedDB and Preact work between steps of the fake clock.
 */
const nodeImmediate = (globalThis as unknown as { setImmediate?: (f: () => void) => void }).setImmediate;
const realTimeout = globalThis.setTimeout;
const realYield = () => new Promise<void>((r) => (nodeImmediate ? nodeImmediate(r) : realTimeout(r, 0)));

async function tick(ms = 50) {
  await vi.advanceTimersByTimeAsync(ms);
  await realYield();
}

/** Advances the fake clock in small steps until `cond` holds. */
async function until(cond: () => boolean, label: string, maxMs = 180_000, step = 100) {
  for (let t = 0; t <= maxMs; t += step) {
    if (cond()) return;
    await tick(step);
  }
  throw new Error(`Timed out waiting for: ${label}`);
}

/** A small deterministic random source. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const onDoneSpy = () => vi.fn<(r: ActivityResult) => void>();
const q = (c: Element, sel: string) => c.querySelector(sel) as HTMLElement | null;
const qa = (c: Element, sel: string) => Array.from(c.querySelectorAll(sel)) as HTMLElement[];

beforeEach(async () => {
  await wipe();
  said.length = 0;
  await put('settings', defaultSettings('p'));
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Watches the pads while the sequence is shown and returns the pads in the order they lit. */
async function watchSequence(c: Element): Promise<number[]> {
  await until(() => q(c, '[data-sequence]')?.dataset.phase === 'show', 'sequence shown');
  const seen: number[] = [];
  let before: string | null = null;
  while (q(c, '[data-sequence]')?.dataset.phase === 'show') {
    const lit = q(c, '[data-pad][data-lit]')?.dataset.pad ?? null;
    if (lit !== null && lit !== before) seen.push(Number(lit));
    before = lit;
    await tick(50);
  }
  return seen;
}

async function waitForInput(c: Element) {
  await until(() => q(c, '[data-sequence]')?.dataset.phase === 'input', 'sequence input');
}

describe('memory and focus games', { timeout: 30_000 }, () => {
  it('registers the four games in the memory area, skill id = activity id, 10 levels', () => {
    for (const id of ['memory.sequence', 'memory.pairs', 'memory.missing', 'focus.stopgo']) {
      const def = registry[id];
      expect(def, id).toBeDefined();
      expect(def.area).toBe('memory');
      expect(def.skillId).toBe(id);
      expect(def.maxLevel).toBe(10);
      expect(def.titleClip.lang).toBe('en');
    }
  });

  it('makeSequence has the asked length, uses only the pads and never lights a pad twice in a row', () => {
    const s = makeSequence(11, 6, seeded(3));
    expect(s).toHaveLength(11);
    for (const p of s) expect(p >= 0 && p < 6).toBe(true);
    for (let i = 1; i < s.length; i++) expect(s[i]).not.toBe(s[i - 1]);
  });

  it('sequence game: repeating the shown order correctly reports correct=total', async () => {
    const onDone = onDoneSpy();
    const { container } = render(<Sequence profileId="p" level={1} lang="en" onDone={onDone} rand={seeded(7)} />);
    await until(() => q(container, '[data-sequence]') !== null, 'sequence loaded');
    // 4 pads at level 1, each with its own shape (not colour alone), big enough for a finger.
    const pads = qa(container, '[data-pad]');
    expect(pads).toHaveLength(4);
    expect(new Set(pads.map((p) => p.dataset.shape)).size).toBe(4);
    for (const p of pads) expect(parseInt(p.style.width, 10)).toBeGreaterThanOrEqual(60);

    for (let round = 0; round < SEQUENCE_ROUNDS; round++) {
      const shown = await watchSequence(container);
      if (round === 0) expect(said.some((s) => s.lang === 'en' && /same order/i.test(s.text ?? ''))).toBe(true);
      expect(shown).toHaveLength(2);
      await waitForInput(container);
      for (const p of shown) fireEvent.click(q(container, `[data-pad="${p}"]`)!);
    }
    await until(() => onDone.mock.calls.length > 0, 'sequence done');
    await tick(5000);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone.mock.calls[0][0]).toEqual({ correct: SEQUENCE_ROUNDS, total: SEQUENCE_ROUNDS, itemResults: [] });
    expect(said.some((s) => s.clipId === 'ui-well-done')).toBe(true);
  });

  it('sequence: one retry of the same order; a second miss shows the order and the round counts as missed', async () => {
    const onDone = onDoneSpy();
    const { container } = render(<Sequence profileId="p" level={2} lang="en" onDone={onDone} rand={seeded(11)} />);
    // Round 1: wrong, then right on the retry (counts as right).
    let shown = await watchSequence(container);
    expect(shown).toHaveLength(3);
    await waitForInput(container);
    fireEvent.click(q(container, `[data-pad="${(shown[0] + 1) % 4}"]`)!);
    const again = await watchSequence(container);
    expect(again).toEqual(shown);
    await waitForInput(container);
    for (const p of again) fireEvent.click(q(container, `[data-pad="${p}"]`)!);
    // Round 2: wrong twice → the order is shown once more, then the game moves on.
    shown = await watchSequence(container);
    await waitForInput(container);
    fireEvent.click(q(container, `[data-pad="${(shown[0] + 1) % 4}"]`)!);
    expect(await watchSequence(container)).toEqual(shown);
    await waitForInput(container);
    fireEvent.click(q(container, `[data-pad="${(shown[0] + 1) % 4}"]`)!);
    await until(() => q(container, '[data-sequence]')?.dataset.phase === 'answer', 'answer shown');
    expect(qa(container, '[data-game-over]')).toHaveLength(0);
    // Rounds 3..5 right.
    for (let round = 2; round < SEQUENCE_ROUNDS; round++) {
      shown = await watchSequence(container);
      await waitForInput(container);
      for (const p of shown) fireEvent.click(q(container, `[data-pad="${p}"]`)!);
    }
    await until(() => onDone.mock.calls.length > 0, 'sequence done');
    expect(onDone.mock.calls[0][0]).toEqual({ correct: SEQUENCE_ROUNDS - 1, total: SEQUENCE_ROUNDS, itemResults: [] });
  });

  it('sequence: taps while the lights are shown are ignored', async () => {
    const onDone = onDoneSpy();
    const { container } = render(<Sequence profileId="p" level={1} lang="en" onDone={onDone} rand={seeded(5)} />);
    await until(() => q(container, '[data-sequence]')?.dataset.phase === 'show', 'shown');
    for (const p of qa(container, '[data-pad]')) fireEvent.click(p);
    expect(q(container, '[data-sequence]')!.dataset.phase).toBe('show');
    expect(q(container, '[data-sequence]')!.dataset.attempt).toBe('0');
  });

  it('pairs at level 1 has 3 pairs; flipping a matched pair keeps them face up', async () => {
    expect(pairsConfig(1).pairs).toBe(3);
    const onDone = onDoneSpy();
    const { container } = render(<Pairs profileId="p" level={1} lang="en" onDone={onDone} rand={seeded(2)} />);
    await until(() => qa(container, '[data-card]').length > 0, 'cards');
    const cards = qa(container, '[data-card]');
    expect(cards).toHaveLength(6);
    expect(new Set(cards.map((c) => c.dataset.pair)).size).toBe(3);
    for (const c of cards) {
      expect(c.dataset.face).toBe('down');
      expect(parseInt(c.style.width, 10)).toBeGreaterThanOrEqual(60);
    }
    const byPair = (id: string) => qa(container, `[data-pair="${id}"]`);
    const ids = [...new Set(cards.map((c) => c.dataset.pair!))];

    // A mismatch flips back after a moment.
    const [a, b] = [byPair(ids[0])[0], byPair(ids[1])[0]];
    fireEvent.click(a);
    fireEvent.click(b);
    expect(a.dataset.face).toBe('up');
    expect(b.dataset.face).toBe('up');
    await until(() => a.dataset.face === 'down' && b.dataset.face === 'down', 'flip back');

    // A match stays face up, also after time passes and after tapping it again.
    const [m1, m2] = byPair(ids[0]);
    fireEvent.click(m1);
    fireEvent.click(m2);
    await tick(3000);
    expect(m1.dataset.face).toBe('up');
    expect(m2.dataset.face).toBe('up');
    expect(m1.hasAttribute('data-matched')).toBe(true);
    fireEvent.click(m1);
    await tick(3000);
    expect(m1.dataset.face).toBe('up');

    for (const id of ids.slice(1)) {
      const [x, y] = byPair(id);
      fireEvent.click(x);
      fireEvent.click(y);
    }
    await until(() => onDone.mock.calls.length > 0, 'pairs done');
    // The first mismatch was a guess (nothing seen before): every pair still counts.
    expect(onDone.mock.calls[0][0]).toEqual({ correct: 3, total: 3, itemResults: [] });
  });

  it('pairs: a mismatch when the partner was already seen counts that pair as missed', async () => {
    const onDone = onDoneSpy();
    const { container } = render(<Pairs profileId="p" level={1} lang="en" onDone={onDone} rand={seeded(4)} />);
    await until(() => qa(container, '[data-card]').length === 6, 'cards');
    const ids = [...new Set(qa(container, '[data-card]').map((c) => c.dataset.pair!))];
    const byPair = (id: string) => qa(container, `[data-pair="${id}"]`);
    // See both cards of pair 0 (in two different turns), then miss it.
    fireEvent.click(byPair(ids[0])[0]);
    fireEvent.click(byPair(ids[1])[0]);
    await until(() => qa(container, '[data-face="up"]').length === 0, 'flip back 1');
    fireEvent.click(byPair(ids[0])[1]);
    fireEvent.click(byPair(ids[2])[0]);
    await until(() => qa(container, '[data-face="up"]').length === 0, 'flip back 2');
    for (const id of ids) {
      const [x, y] = byPair(id);
      fireEvent.click(x);
      fireEvent.click(y);
    }
    await until(() => onDone.mock.calls.length > 0, 'pairs done');
    expect(onDone.mock.calls[0][0]).toEqual({ correct: 2, total: 3, itemResults: [] });
  });

  it('pairs at a letter level uses only letters the child has met and says the letter name on flip', async () => {
    // Alif and Ba known → Alif, Ba and Ta are open.
    await put('reviews', { profileId: 'p', itemId: 'ar:alif', box: 2, due: '2099-01-01' });
    await put('reviews', { profileId: 'p', itemId: 'ar:ba', box: 1, due: '2099-01-01' });
    const open = unlockedLetterIds(new Map([['alif', 2], ['ba', 1]]));
    expect(pairsConfig(4).kind).toBe('letter');
    const onDone = onDoneSpy();
    const { container } = render(<Pairs profileId="p" level={4} lang="en" onDone={onDone} rand={seeded(9)} />);
    await until(() => qa(container, '[data-card]').length > 0, 'cards');
    expect(qa(container, '[data-card]')).toHaveLength(pairsConfig(4).pairs * 2);
    const letterCards = qa(container, '[data-card][data-letter]');
    expect(letterCards.length).toBe(open.length * 2);
    for (const c of letterCards) expect(open).toContain(c.dataset.letter);
    fireEvent.click(letterCards[0]);
    await tick(50);
    expect(said.some((s) => s.clipId === `ar-letter-${letterCards[0].dataset.letter}` && s.lang === 'ar')).toBe(true);
    // The face-up letter is shown right-to-left in the Arabic font.
    expect(letterCards[0].querySelector('[dir="rtl"][lang="ar"]')).not.toBeNull();
  });

  it('pairs at a word level matches an English word card to its picture card', async () => {
    const onDone = onDoneSpy();
    const { container } = render(<Pairs profileId="p" level={7} lang="en" onDone={onDone} rand={seeded(1)} />);
    await until(() => qa(container, '[data-card]').length > 0, 'cards');
    const pair = qa(container, '[data-card]')[0].dataset.pair!;
    const [x, y] = qa(container, `[data-pair="${pair}"]`);
    expect(new Set([x.dataset.kind, y.dataset.kind])).toEqual(new Set(['word', 'picture']));
    const word = x.dataset.kind === 'word' ? x : y;
    fireEvent.click(word);
    await tick(50);
    expect(said.some((s) => s.lang === 'en' && s.text === word.textContent)).toBe(true);
  });

  it('pairs stays English for an Arabic-first child: the host passes lang "en" to it', async () => {
    await put('profiles', { ...mkProfile('p'), firstLang: 'ar' });
    await put('skills', { profileId: 'p', skillId: 'memory.pairs', level: 7, upStreak: 0, downStreak: 0 });
    expect(registry['memory.pairs'].followsFirstLang).toBeFalsy();
    const { container } = render(<ActivityHost profileId="p" activityId="memory.pairs" />);
    await until(() => qa(container, '[data-card]').length > 0, 'cards');
    const word = qa(container, '[data-kind="word"]')[0];
    fireEvent.click(word);
    await tick(50);
    expect(word.querySelector('[lang="ar"]')).toBeNull();
    expect(said.some((s) => s.lang === 'en' && s.text === word.textContent)).toBe(true);
    expect(said.some((s) => s.lang === 'ar')).toBe(false);
  });

  async function playMissingRound(c: Element, pickWrong: boolean) {
    await until(() => q(c, '[data-missing]')?.dataset.phase === 'look', 'look');
    const before = qa(c, '[data-obj]').map((o) => o.dataset.obj!);
    await until(() => q(c, '[data-missing]')?.dataset.phase === 'choose', 'choose');
    const after = new Set(qa(c, '[data-obj]').map((o) => o.dataset.obj!));
    const gone = before.filter((id) => !after.has(id));
    if (pickWrong) {
      const wrong = qa(c, '[data-option]').find((o) => !gone.includes(o.dataset.option!))!;
      fireEvent.click(wrong);
    } else {
      for (const id of gone) fireEvent.click(q(c, `[data-option="${id}"]`)!);
    }
    return { before, gone };
  }

  it("what's missing: choosing the removed object is correct", async () => {
    const onDone = onDoneSpy();
    const { container } = render(<WhatsMissing profileId="p" level={1} lang="en" onDone={onDone} rand={seeded(8)} />);
    for (let round = 0; round < MISSING_ROUNDS; round++) {
      const { before, gone } = await playMissingRound(container, false);
      expect(before).toHaveLength(3);
      expect(gone).toHaveLength(1);
      if (round === 0) {
        // Every answer choice is big enough for a finger, and the missing one is among them.
        const opts = qa(container, '[data-option]');
        expect(opts.length).toBeGreaterThanOrEqual(3);
        for (const o of opts) expect(parseInt(o.style.width, 10)).toBeGreaterThanOrEqual(60);
      }
    }
    await until(() => onDone.mock.calls.length > 0, 'missing done');
    expect(onDone.mock.calls[0][0]).toEqual({ correct: MISSING_ROUNDS, total: MISSING_ROUNDS, itemResults: [] });
  });

  it("what's missing: a wrong choice shows what was missing, then the game goes on", async () => {
    const onDone = onDoneSpy();
    const { container } = render(<WhatsMissing profileId="p" level={6} lang="en" onDone={onDone} rand={seeded(12)} />);
    const { gone } = await playMissingRound(container, true);
    expect(gone).toHaveLength(2);
    await until(() => q(container, '[data-missing]')?.dataset.phase === 'reveal', 'reveal');
    expect(qa(container, '[data-reveal]').map((r) => r.dataset.obj).sort()).toEqual([...gone].sort());
    for (let round = 1; round < MISSING_ROUNDS; round++) await playMissingRound(container, false);
    await until(() => onDone.mock.calls.length > 0, 'missing done');
    expect(onDone.mock.calls[0][0]).toEqual({ correct: MISSING_ROUNDS - 1, total: MISSING_ROUNDS, itemResults: [] });
  });

  async function playStopGo(c: Element, tapSleeping: boolean) {
    await until(() => q(c, '[data-start]') !== null, 'start button');
    fireEvent.click(q(c, '[data-start]')!);
    const counts = { go: 0, stop: 0 };
    let last = '';
    while (q(c, '[data-stopgo]')?.dataset.phase === 'play') {
      const a = q(c, '[data-animal]');
      if (a && a.dataset.trial !== last) {
        last = a.dataset.trial!;
        counts[a.dataset.animal as 'go' | 'stop'] += 1;
        if (a.dataset.animal === 'go' || tapSleeping) fireEvent.click(a);
      }
      await tick(100);
    }
    return counts;
  }

  it('stop-go: tapping every awake animal and holding back on the sleeping ones is a full score', async () => {
    const onDone = onDoneSpy();
    const { container } = render(<StopGo profileId="p" level={1} lang="en" onDone={onDone} rand={seeded(6)} />);
    await until(() => q(container, '[data-start]') !== null, 'start button');
    // Awake and sleeping look different: not only a different face, also a different colour and shape.
    const demoGo = q(container, '[data-demo="go"]')!;
    const demoStop = q(container, '[data-demo="stop"]')!;
    expect(demoGo.textContent).not.toBe(demoStop.textContent);
    expect(demoGo.style.borderRadius).not.toBe(demoStop.style.borderRadius);
    expect(demoGo.style.background).not.toBe(demoStop.style.background);
    const counts = await playStopGo(container, false);
    const { durationSec, speedMs } = stopGoConfig(1);
    const trials = Math.floor((durationSec * 1000) / speedMs);
    expect(counts.go + counts.stop).toBe(trials);
    expect(counts.go).toBeGreaterThan(0);
    expect(counts.stop).toBeGreaterThan(0);
    await until(() => onDone.mock.calls.length > 0, 'stop-go done');
    expect(onDone.mock.calls[0][0]).toEqual({ correct: trials, total: trials, itemResults: [] });
  });

  it('stop-go: tapping a sleeping animal gets a soft hint and does not count', async () => {
    const onDone = onDoneSpy();
    const { container } = render(<StopGo profileId="p" level={1} lang="en" onDone={onDone} rand={seeded(6)} />);
    const counts = await playStopGo(container, true);
    expect(said.some((s) => s.lang === 'en' && /sleeping/i.test(s.text ?? ''))).toBe(true);
    await until(() => onDone.mock.calls.length > 0, 'stop-go done');
    const r = onDone.mock.calls[0][0];
    expect(r.total).toBe(counts.go + counts.stop);
    expect(r.correct).toBe(counts.go);
  });

  it('stop-go: an awake animal not tapped in time is a miss', async () => {
    const onDone = onDoneSpy();
    const { container } = render(<StopGo profileId="p" level={1} lang="en" onDone={onDone} rand={seeded(6)} />);
    await until(() => q(container, '[data-start]') !== null, 'start button');
    fireEvent.click(q(container, '[data-start]')!);
    let stops = 0;
    let last = '';
    while (q(container, '[data-stopgo]')?.dataset.phase === 'play') {
      const a = q(container, '[data-animal]');
      if (a && a.dataset.trial !== last) {
        last = a.dataset.trial!;
        if (a.dataset.animal === 'stop') stops++;
      }
      await tick(100);
    }
    await until(() => onDone.mock.calls.length > 0, 'stop-go done');
    expect(onDone.mock.calls[0][0].correct).toBe(stops);
  });

  it('stop-go clears every timer on unmount and never reports afterwards', async () => {
    const onDone = onDoneSpy();
    const { container, unmount } = render(<StopGo profileId="p" level={1} lang="en" onDone={onDone} rand={seeded(6)} />);
    await until(() => q(container, '[data-start]') !== null, 'start button');
    fireEvent.click(q(container, '[data-start]')!);
    await until(() => q(container, '[data-animal]') !== null, 'first animal');
    await tick(2000);
    unmount();
    await tick(200);
    expect(vi.getTimerCount()).toBe(0);
    await tick(120_000);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('sequence and what\'s missing clear their timers on unmount', async () => {
    const s = render(<Sequence profileId="p" level={10} lang="en" onDone={onDoneSpy()} rand={seeded(1)} />);
    await until(() => q(s.container, '[data-sequence]')?.dataset.phase === 'show', 'shown');
    s.unmount();
    await tick(200);
    expect(vi.getTimerCount()).toBe(0);
    const m = render(<WhatsMissing profileId="p" level={1} lang="en" onDone={onDoneSpy()} rand={seeded(1)} />);
    await until(() => q(m.container, '[data-missing]')?.dataset.phase === 'look', 'look');
    m.unmount();
    await tick(200);
    expect(vi.getTimerCount()).toBe(0);
  });
});
