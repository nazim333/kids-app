import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { pickVoice, speak, voiceStatus } from '../../src/audio/speech';

const v = (lang: string, name = lang) => ({ lang, name }) as SpeechSynthesisVoice;

describe('pickVoice', () => {
  it('prefers en-GB over en-US', () => {
    expect(pickVoice([v('en-US'), v('en-GB'), v('ar-SA')], 'en')?.lang).toBe('en-GB');
  });
  it('falls back to any en-* voice', () => {
    expect(pickVoice([v('fr-FR'), v('en-AU')], 'en')?.lang).toBe('en-AU');
  });
  it('prefers ar-SA, else any ar-*', () => {
    expect(pickVoice([v('ar-EG'), v('ar-SA')], 'ar')?.lang).toBe('ar-SA');
    expect(pickVoice([v('en-GB'), v('ar-EG')], 'ar')?.lang).toBe('ar-EG');
  });
  it('returns null when no Arabic voice exists', () => {
    expect(pickVoice([v('en-GB'), v('en-US')], 'ar')).toBeNull();
  });
});

describe('speak', () => {
  let synth: {
    voices: SpeechSynthesisVoice[];
    getVoices: () => SpeechSynthesisVoice[];
    speak: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
    addEventListener: ReturnType<typeof vi.fn>;
    removeEventListener: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    synth = {
      voices: [],
      getVoices: () => synth.voices,
      speak: vi.fn((u: { onend?: () => void }) => u.onend?.()),
      cancel: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      text: string; lang = ''; rate = 1; voice: unknown = null;
      onend?: () => void; onerror?: () => void;
      constructor(text: string) { this.text = text; }
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('resolves without throwing when no voices ever load', async () => {
    const p = speak('hello', 'en');
    await vi.advanceTimersByTimeAsync(2500);
    await expect(p).resolves.toBeUndefined();
    expect(synth.speak).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalled();
  });

  it('speaks with the picked en-GB voice and the given rate', async () => {
    synth.voices = [v('en-US'), v('en-GB')];
    await speak('hello', 'en', { rate: 0.8 });
    const u = synth.speak.mock.calls[0][0];
    expect(u.voice.lang).toBe('en-GB');
    expect(u.lang).toBe('en-GB');
    expect(u.rate).toBe(0.8);
  });

  it('voiceStatus reports which languages have a voice', async () => {
    synth.voices = [v('en-GB')];
    const p = voiceStatus();
    await vi.advanceTimersByTimeAsync(2500);
    expect(await p).toEqual({ en: true, ar: false });
  });
});