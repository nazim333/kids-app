import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { record } from '../../src/audio/recorder';

let track: { stop: ReturnType<typeof vi.fn> };

class FakeRecorder {
  static failOn: 'construct' | 'start' | 'stop' | null = null;
  static isTypeSupported = (m: string) => m === 'audio/mp4';
  state = 'inactive';
  mimeType = 'audio/mp4';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: ((e: Event) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  constructor() {
    if (FakeRecorder.failOn === 'construct') throw new Error('NotSupportedError');
  }
  start() {
    if (FakeRecorder.failOn === 'start') throw new Error('InvalidStateError');
    this.state = 'recording';
  }
  stop() {
    if (FakeRecorder.failOn === 'stop') throw new Error('stop failed');
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['abc']) });
    queueMicrotask(() => this.onstop?.(new Event('stop')));
  }
}

beforeEach(() => {
  track = { stop: vi.fn() };
  FakeRecorder.failOn = null;
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [track] })) },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('record', () => {
  it('stop() returns the audio and turns the microphone off', async () => {
    const r = await record();
    expect(track.stop).not.toHaveBeenCalled();
    const blob = await r.stop();
    expect(blob.type).toBe('audio/mp4');
    expect(blob.size).toBe(3);
    expect(track.stop).toHaveBeenCalled();
  });

  for (const failOn of ['construct', 'start'] as const) {
    it(`turns the microphone off when the recorder fails to ${failOn}`, async () => {
      FakeRecorder.failOn = failOn;
      await expect(record()).rejects.toThrow();
      expect(track.stop).toHaveBeenCalled();
    });
  }

  it('turns the microphone off when stopping throws', async () => {
    const r = await record();
    FakeRecorder.failOn = 'stop';
    await expect(r.stop()).rejects.toThrow('stop failed');
    expect(track.stop).toHaveBeenCalled();
  });
});
