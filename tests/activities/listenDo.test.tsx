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
import { LISTEN_ROUNDS, ListenDo, makeRounds, type ListenRound } from '../../src/activities/ListenDo';
import { describeSteps, isMovable, objectById, type Step } from '../../src/content/listenDo';

const nodeImmediate = (globalThis as unknown as { setImmediate?: (f: () => void) => void }).setImmediate;
const realTimeout = globalThis.setTimeout;
const realYield = () => new Promise<void>((r) => (nodeImmediate ? nodeImmediate(r) : realTimeout(r, 0)));

async function tick(ms = 50) {
  await vi.advanceTimersByTimeAsync(ms);
  await realYield();
}

async function until(cond: () => boolean, label: string, maxMs = 180_000, step = 100) {
  for (let t = 0; t <= maxMs; t += step) {
    if (cond()) return;
    await tick(step);
  }
  throw new Error(`Timed out waiting for: ${label}`);
}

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
const phase = (c: Element) => q(c, '[data-listendo]')?.dataset.phase;
const round = (c: Element) => Number(q(c, '[data-listendo]')?.dataset.round);

/** Does one step the way a child would: tap; colour then thing; thing then place. */
function perform(c: Element, s: Step) {
  const click = (sel: string) => {
    const el = q(c, sel);
    if (!el) throw new Error(`No element ${sel}`);
    fireEvent.click(el);
  };
  if (s.verb === 'color') click(`[data-color="${s.color}"]`);
  click(`[data-obj="${s.target}"]`);
  if (s.verb === 'move') click(`[data-obj="${s.to}"]`);
}

async function waitToDo(c: Element, r: number) {
  await until(() => phase(c) === 'do' && round(c) === r, `round ${r} ready`);
}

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

describe('listen and do', { timeout: 60_000 }, () => {
  it('is registered as memory.listendo, skill multistep.listen, in the memory area, 10 levels', () => {
    const def = registry['memory.listendo'];
    expect(def).toBeDefined();
    expect(def.area).toBe('memory');
    expect(def.skillId).toBe('multistep.listen');
    expect(def.maxLevel).toBe(10);
    expect(def.titleClip.lang).toBe('en');
  });

  it('speaks the instruction in English once; doing every step in order reports all rounds correct', async () => {
    const rounds = makeRounds(5, seeded(3));
    const onDone = onDoneSpy();
    const { container } = render(<ListenDo profileId="p" level={5} lang="en" onDone={onDone} rand={seeded(3)} />);
    for (let r = 0; r < LISTEN_ROUNDS; r++) {
      await waitToDo(container, r);
      const objs = qa(container, '[data-obj]');
      expect(objs.length).toBeGreaterThanOrEqual(8);
      expect(objs.length).toBeLessThanOrEqual(12);
      const spoken = describeSteps(rounds[r].steps, rounds[r].scene, 'en').spoken;
      expect(said.filter((s) => s.text === spoken && s.lang === 'en')).toHaveLength(1);
      for (const s of rounds[r].steps) perform(container, s);
    }
    await until(() => onDone.mock.calls.length > 0, 'done');
    await tick(5000);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone.mock.calls[0][0]).toEqual({ correct: LISTEN_ROUNDS, total: LISTEN_ROUNDS, itemResults: [] });
  });

  it('palette buttons and the language switch are big enough; a colour says its name', async () => {
    const { container } = render(<ListenDo profileId="p" level={1} lang="en" onDone={onDoneSpy()} rand={seeded(2)} />);
    await waitToDo(container, 0);
    const colors = qa(container, '[data-color]');
    expect(colors.length).toBeGreaterThanOrEqual(4);
    for (const b of [...colors, q(container, '[data-lang-toggle]')!]) {
      expect(parseInt(b.style.width, 10)).toBeGreaterThanOrEqual(60);
      expect(parseInt(b.style.height, 10)).toBeGreaterThanOrEqual(60);
    }
    said.length = 0;
    fireEvent.click(q(container, '[data-color="red"]')!);
    await tick();
    expect(said.some((s) => s.text === 'red' && s.lang === 'en')).toBe(true);
  });

  it('doing the steps out of order is not correct', async () => {
    // A room where doing step 2 first is a real (judged) action, not just picking something up.
    const judged = (s: Step) => s.verb !== 'tap';
    let seed = 1;
    let rounds: ListenRound[] = [];
    for (; seed < 500; seed++) {
      rounds = makeRounds(3, seeded(seed));
      if (judged(rounds[0].steps[1])) break;
    }
    expect(judged(rounds[0].steps[1])).toBe(true);
    const onDone = onDoneSpy();
    const { container } = render(<ListenDo profileId="p" level={3} lang="en" onDone={onDone} rand={seeded(seed)} />);
    await waitToDo(container, 0);
    perform(container, rounds[0].steps[1]);
    await tick();
    // Gentle: a hint shows what was asked, step by step, then the game goes on (no game over).
    expect(phase(container)).toBe('hint');
    expect(qa(container, '[data-hint] [data-step]')).toHaveLength(rounds[0].steps.length);
    expect(said.some((s) => /nice try/i.test(s.text ?? ''))).toBe(true);
    const { parts } = describeSteps(rounds[0].steps, rounds[0].scene, 'en');
    await until(() => parts.every((p) => said.some((s) => s.text === p)), 'each step said again');
    for (let r = 1; r < LISTEN_ROUNDS; r++) {
      await waitToDo(container, r);
      for (const s of rounds[r].steps) perform(container, s);
    }
    await until(() => onDone.mock.calls.length > 0, 'done');
    expect(onDone.mock.calls[0][0]).toEqual({ correct: LISTEN_ROUNDS - 1, total: LISTEN_ROUNDS, itemResults: [] });
  });

  it('replay button is hidden from level 4', async () => {
    const a = render(<ListenDo profileId="p" level={3} lang="en" onDone={onDoneSpy()} rand={seeded(1)} />);
    await waitToDo(a.container, 0);
    const replay = q(a.container, '[data-replay]');
    expect(replay).not.toBeNull();
    said.length = 0;
    fireEvent.click(replay!);
    await tick();
    const r3 = makeRounds(3, seeded(1))[0];
    expect(said.map((s) => s.text)).toContain(describeSteps(r3.steps, r3.scene, 'en').spoken);
    a.unmount();
    for (const level of [4, 7, 10]) {
      const b = render(<ListenDo profileId="p" level={level} lang="en" onDone={onDoneSpy()} rand={seeded(1)} />);
      await waitToDo(b.container, 0);
      expect(q(b.container, '[data-replay]')).toBeNull();
      b.unmount();
    }
  });

  it('the language switch plays the game in Arabic, with feminine imperatives for a girl', async () => {
    await put('profiles', { ...mkProfile('p'), gender: 'girl' });
    const rounds = makeRounds(5, seeded(8));
    const { container } = render(<ListenDo profileId="p" level={5} lang="en" onDone={onDoneSpy()} rand={seeded(8)} />);
    await until(() => q(container, '[data-lang-toggle]') !== null, 'loaded');
    expect(q(container, '[data-listendo]')!.dataset.lang).toBe('en');
    fireEvent.click(q(container, '[data-lang-toggle]')!);
    await waitToDo(container, 0);
    expect(q(container, '[data-listendo]')!.dataset.lang).toBe('ar');
    const ar = describeSteps(rounds[0].steps, rounds[0].scene, 'ar', 'girl').spoken;
    expect(ar).toMatch(/^أَوَّلًا، /);
    expect(ar).toMatch(/اِلْمِسِي|الْمِسِي|لَوِّنِي|ضَعِي/);
    // The language name is said as العَرَبِيَّة.
    expect(said.some((s) => s.text === 'العَرَبِيَّة' && s.lang === 'ar')).toBe(true);
    expect(said.some((s) => s.text === ar && s.lang === 'ar')).toBe(true);
    // And back to English for the next instruction.
    for (const s of rounds[0].steps) perform(container, s);
    fireEvent.click(q(container, '[data-lang-toggle]')!);
    await waitToDo(container, 1);
    expect(said.some((s) => s.text === describeSteps(rounds[1].steps, rounds[1].scene, 'en').spoken)).toBe(true);
  });

  it('starts in Arabic when the host passes lang "ar" (the child put Arabic first); the switch goes to English', async () => {
    const rounds = makeRounds(5, seeded(8));
    const { container } = render(<ListenDo profileId="p" level={5} lang="ar" onDone={onDoneSpy()} rand={seeded(8)} />);
    await waitToDo(container, 0);
    expect(q(container, '[data-listendo]')!.dataset.lang).toBe('ar');
    const ar = describeSteps(rounds[0].steps, rounds[0].scene, 'ar', 'boy').spoken;
    expect(said.some((s) => s.text === ar && s.lang === 'ar')).toBe(true);
    for (const s of rounds[0].steps) perform(container, s);
    fireEvent.click(q(container, '[data-lang-toggle]')!);
    await waitToDo(container, 1);
    expect(q(container, '[data-listendo]')!.dataset.lang).toBe('en');
    expect(said.some((s) => s.text === describeSteps(rounds[1].steps, rounds[1].scene, 'en').spoken)).toBe(true);
  });

  it('a wrong tap on a movable thing is judged: it gives the hint (no sweeping through things unjudged)', async () => {
    for (const level of [1, 3]) {
      said.length = 0;
      const rounds = makeRounds(level, seeded(level * 7));
      const want = rounds[0].steps[0];
      const other = rounds[0].scene.objects.find((o) => isMovable(o) && o.id !== want.target)!;
      const v = render(<ListenDo profileId="p" level={level} lang="en" onDone={onDoneSpy()} rand={seeded(level * 7)} />);
      await waitToDo(v.container, 0);
      fireEvent.click(q(v.container, `[data-obj="${other.id}"]`)!);
      await tick();
      expect(phase(v.container), `level ${level}`).toBe('hint');
      expect(q(v.container, '[data-held]')).toBeNull();
      v.unmount();
    }
  });

  it('after a move, the asked tap on a place still counts (nothing stays lifted by accident)', async () => {
    const fits = (r: ListenRound) => r.steps.some((s, i) => i > 0 && s.verb === 'tap' && objectById(s.target).kind === 'place'
      && r.steps.slice(0, i).some((p) => p.verb === 'move'));
    let seed = 1;
    for (; seed < 3000; seed++) if (fits(makeRounds(7, seeded(seed))[0])) break;
    const rounds = makeRounds(7, seeded(seed));
    expect(fits(rounds[0])).toBe(true);
    const onDone = onDoneSpy();
    const { container } = render(<ListenDo profileId="p" level={7} lang="en" onDone={onDone} rand={seeded(seed)} />);
    await waitToDo(container, 0);
    for (const s of rounds[0].steps) {
      perform(container, s);
      expect(phase(container)).not.toBe('hint');
    }
    expect(phase(container)).toBe('feedback');
    for (let r = 1; r < LISTEN_ROUNDS; r++) {
      await waitToDo(container, r);
      for (const s of rounds[r].steps) perform(container, s);
    }
    await until(() => onDone.mock.calls.length > 0, 'done');
    expect(onDone.mock.calls[0][0].correct).toBe(LISTEN_ROUNDS);
  });

  it('tapping the armed colour again puts the brush down, so a later asked tap still counts', async () => {
    let seed = 1;
    for (; seed < 3000; seed++) {
      const s = makeRounds(1, seeded(seed))[0].steps[0];
      if (s.verb === 'tap' && objectById(s.target).kind === 'colorable') break;
    }
    const step = makeRounds(1, seeded(seed))[0].steps[0];
    expect(step.verb === 'tap' && objectById(step.target).kind === 'colorable').toBe(true);
    const { container } = render(<ListenDo profileId="p" level={1} lang="en" onDone={onDoneSpy()} rand={seeded(seed)} />);
    await waitToDo(container, 0);
    const red = q(container, '[data-color="red"]')!;
    fireEvent.click(red);
    expect(red.hasAttribute('data-armed')).toBe(true);
    fireEvent.click(red);
    expect(red.hasAttribute('data-armed')).toBe(false);
    fireEvent.click(q(container, `[data-obj="${step.target}"]`)!);
    await tick();
    expect(phase(container)).toBe('feedback');
    expect(q(container, `[data-obj="${step.target}"]`)!.dataset.fill).toBeUndefined();
  });

  it('closing the game mid-instruction stops its timers (no report later)', async () => {
    const onDone = onDoneSpy();
    const { container, unmount } = render(<ListenDo profileId="p" level={2} lang="en" onDone={onDone} rand={seeded(4)} />);
    await until(() => phase(container) === 'listen' || phase(container) === 'do', 'started');
    unmount();
    await tick(60_000);
    expect(onDone).not.toHaveBeenCalled();
  });
});
