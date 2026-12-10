import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../src/data/db', () => ({ get: vi.fn(), put: vi.fn() }));
vi.mock('../../src/audio/speech', () => ({ speak: vi.fn(async () => {}) }));

import { get } from '../../src/data/db';
import { speak } from '../../src/audio/speech';
import { playClip, say } from '../../src/audio/clips';

class FakeAudio extends EventTarget {
  static last: FakeAudio;
  src = '';
  /** 'ended' | 'error' | 'reject' */
  mode: string = 'ended';
  pause = vi.fn();
  load = vi.fn();
  constructor() { super(); FakeAudio.last = this; }
  play() {
    if (this.mode === 'reject') return Promise.reject(new Error('NotAllowedError'));
    queueMicrotask(() => this.dispatchEvent(new Event(this.mode)));
    return Promise.resolve();
  }
}

beforeEach(() => {
  vi.stubGlobal('Audio', FakeAudio);
  URL.createObjectURL = vi.fn(() => 'blob:fake');
  URL.revokeObjectURL = vi.fn();
  vi.mocked(get).mockResolvedValue(undefined);
  vi.mocked(speak).mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('playClip', () => {
  it('plays the bundled mp3 when there is no override', async () => {
    await playClip('letter-b');
    expect(FakeAudio.last.src).toBe('/audio/clips/letter-b.mp3');
  });

  it('follows the site base path (GitHub Pages subpath)', async () => {
    vi.stubEnv('BASE_URL', '/kids-app/');
    await playClip('letter-b');
    expect(FakeAudio.last.src).toBe('/kids-app/audio/clips/letter-b.mp3');
    vi.unstubAllEnvs();
  });

  it('uses the parent override blob when one is stored', async () => {
    const blob = new Blob(['x'], { type: 'audio/mp4' });
    vi.mocked(get).mockResolvedValue({ clipId: 'letter-b', blob });
    await playClip('letter-b');
    expect(get).toHaveBeenCalledWith('audio', 'letter-b');
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(FakeAudio.last.src).toBe('blob:fake');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake');
  });

  it('rejects when the file errors instead of hanging', async () => {
    FakeAudio.prototype.play = function (this: FakeAudio) {
      queueMicrotask(() => this.dispatchEvent(new Event('error')));
      return Promise.resolve();
    };
    await expect(playClip('missing')).rejects.toThrow();
  });

  it('rejects when play() is blocked', async () => {
    FakeAudio.prototype.play = () => Promise.reject(new Error('NotAllowedError'));
    await expect(playClip('x')).rejects.toThrow('NotAllowedError');
  });
});

describe('say', () => {
  it('uses the clip, not speech, when clipId is given', async () => {
    FakeAudio.prototype.play = function (this: FakeAudio) {
      queueMicrotask(() => this.dispatchEvent(new Event('ended')));
      return Promise.resolve();
    };
    await say({ clipId: 'letter-b', text: 'b', lang: 'en' });
    expect(speak).not.toHaveBeenCalled();
  });

  it('falls back to speech when the clip fails and text was given', async () => {
    FakeAudio.prototype.play = function (this: FakeAudio) {
      queueMicrotask(() => this.dispatchEvent(new Event('error')));
      return Promise.resolve();
    };
    await say({ clipId: 'missing', text: 'b', lang: 'en' });
    expect(speak).toHaveBeenCalledWith('b', 'en');
    expect(console.warn).toHaveBeenCalled();
  });

  it('speaks text when no clipId is given', async () => {
    await say({ text: 'marhaba', lang: 'ar' });
    expect(speak).toHaveBeenCalledWith('marhaba', 'ar');
  });
});