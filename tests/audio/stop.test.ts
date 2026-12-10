import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../src/data/db', () => ({ get: vi.fn(async () => undefined), put: vi.fn() }));

let playClip: typeof import('../../src/audio/clips').playClip;
let unlockAudio: typeof import('../../src/audio/clips').unlockAudio;
let speak: typeof import('../../src/audio/speech').speak;

class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
  src = '';
  pause = vi.fn();
  constructor() { super(); FakeAudio.all.push(this); }
  play = vi.fn(() => Promise.resolve());
}

let synth: { getVoices: () => SpeechSynthesisVoice[]; speak: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> };

beforeEach(async () => {
  FakeAudio.all = [];
  synth = {
    getVoices: () => [{ lang: 'en-GB', name: 'x' } as SpeechSynthesisVoice],
    speak: vi.fn((u: { onend?: () => void }) => u.onend?.()),
    cancel: vi.fn(),
  };
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', class { onend?: () => void; onerror?: () => void; constructor(public text: string) {} });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.resetModules(); // fresh shared element and unlock state per test
  ({ playClip, unlockAudio } = await import('../../src/audio/clips'));
  ({ speak } = await import('../../src/audio/speech'));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('speech and clips stop each other', () => {
  it('a second playClip stops the first', async () => {
    const first = playClip('a');
    await tick();
    const second = playClip('b');
    await tick();
    await expect(first).resolves.toBeUndefined();
    expect(FakeAudio.all[0].pause).toHaveBeenCalled();
    FakeAudio.all[0].dispatchEvent(new Event('ended'));
    await expect(second).resolves.toBeUndefined();
  });

  it('playClip cancels speech', async () => {
    const p = playClip('a');
    await tick();
    expect(synth.cancel).toHaveBeenCalled();
    FakeAudio.all[0].dispatchEvent(new Event('ended'));
    await p;
  });

  it('speak stops a playing clip', async () => {
    const clip = playClip('a');
    await tick();
    await speak('hi', 'en');
    await expect(clip).resolves.toBeUndefined();
    expect(FakeAudio.all[0].pause).toHaveBeenCalled();
  });
});

describe('unlockAudio', () => {
  it('uses its own element and does not touch the shared clip element', async () => {
    const clip = playClip('a');
    await tick();
    const shared = FakeAudio.all[0];
    expect(await unlockAudio()).toBe(true);
    expect(FakeAudio.all[1]).not.toBe(shared);
    expect(shared.src).toBe('/audio/clips/a.mp3');
    shared.dispatchEvent(new Event('ended'));
    await clip;
  });

  it('is idempotent once it has succeeded', async () => {
    await unlockAudio();
    const n = FakeAudio.all.length;
    expect(await unlockAudio()).toBe(true);
    expect(FakeAudio.all.length).toBe(n);
  });
});