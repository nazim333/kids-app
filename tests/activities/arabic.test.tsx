import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { go, screen } from '../../src/app';
import { defaultSettings, get, put, putMany } from '../../src/data/db';
import { ARABIC_LETTERS } from '../../src/content/arabicLetters';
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
import { ArabicLetterLesson } from '../../src/activities/ArabicLetterLesson';
import { LetterFormsMatch, pickFormPairs } from '../../src/activities/LetterFormsMatch';
import { ArabicSounds } from '../../src/activities/ArabicSounds';
import { ArabicPlacement, PLACEMENT_LETTERS } from '../../src/activities/ArabicPlacement';
import { AreaPicker } from '../../src/screens/AreaPicker';

const ARABIC_CHAR = /[؀-ۿ]/;
const ARABIC_DIGIT = /[٠-٩۰-۹]/;
const byId = (id: string) => ARABIC_LETTERS.find((l) => l.id === id)!;

function renderLesson(level: number, extra: { reviewItemIds?: string[] } = {}) {
  const onDone = vi.fn<(r: ActivityResult) => void>();
  const r = render(<ArabicLetterLesson profileId="p" level={level} lang="en" onDone={onDone} {...extra} />);
  return { ...r, onDone };
}

async function click(container: Element, sel: string) {
  await waitFor(() => expect(container.querySelector(sel)).not.toBeNull());
  fireEvent.click(container.querySelector(sel)!);
}

/** Every text node with Arabic letters sits in a right-to-left block using the Arabic font. */
function expectArabicRtl(container: Element) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let found = 0;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!ARABIC_CHAR.test(n.textContent ?? '')) continue;
    found++;
    const block = n.parentElement!.closest('[dir="rtl"]') as HTMLElement | null;
    expect(block, n.textContent ?? '').not.toBeNull();
    expect(block!.getAttribute('lang')).toBe('ar');
    expect(block!.style.fontFamily).toContain('Noto Naskh Arabic');
  }
  expect(found).toBeGreaterThan(0);
  expect(ARABIC_DIGIT.test(container.textContent ?? '')).toBe(false);
}

beforeEach(async () => {
  await wipe();
  said.length = 0;
  await put('settings', defaultSettings('p'));
});
afterEach(() => cleanup());

describe('Arabic activities', () => {
  it('registers the Arabic activities in the arabic area; the lesson owns ar: reviews', () => {
    for (const id of ['arabic.lesson', 'arabic.forms', 'arabic.sounds', 'arabic.placement']) {
      expect(registry[id]?.area).toBe('arabic');
    }
    expect(registry['arabic.lesson'].skillId).toBe('arabic.letters');
    expect(registry['arabic.lesson'].reviewPrefix).toBe('ar:');
    expect(registry['arabic.forms'].skillId).toBe('arabic.forms');
    expect(registry['arabic.sounds'].skillId).toBe('arabic.harakat');
    expect(registry['arabic.placement'].placement).toBe(true);
  });

  it('lesson reports ar:<id> item results', async () => {
    const { container, onDone } = renderLesson(1);
    await waitFor(() => expect(container.querySelector('[data-big-letter="alif"]')).not.toBeNull());
    // Hears the letter name and its three short-vowel sounds.
    await waitFor(() => expect(said.some((s) => s.clipId === 'ar-letter-alif' && s.lang === 'ar')).toBe(true));
    for (const h of ['a', 'i', 'u']) expect(said.some((s) => s.clipId === `ar-sound-alif-${h}`)).toBe(true);
    await click(container, '[data-next]');
    await click(container, '[data-pic="alif"]');
    // The tapped word is spoken in Arabic.
    expect(said.some((s) => s.lang === 'ar' && byId('alif').words.some((w) => s.text === w.word.replace(/ٌ$/, '')))).toBe(true);
    await waitFor(() => expect(container.querySelectorAll('[data-letter]').length).toBe(4));
    // A double tap on the last answer counts once.
    await click(container, '[data-letter="alif"]');
    fireEvent.click(container.querySelector('[data-letter="alif"]')!);
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone.mock.calls[0][0]).toEqual({ correct: 2, total: 2, itemResults: [{ itemId: 'ar:alif', correct: true }] });
  });

  it('lesson teaches the next unlocked letter', async () => {
    await put('reviews', { profileId: 'p', itemId: 'ar:alif', box: 1, due: '2099-01-01' });
    const { container } = renderLesson(1);
    await waitFor(() => expect(container.querySelector('[data-big-letter="ba"]')).not.toBeNull());
  });

  it('wrong answer speaks a hint and allows retry', async () => {
    const { container, onDone } = renderLesson(1);
    await click(container, '[data-next]');
    await waitFor(() => expect(container.querySelectorAll('[data-pic]').length).toBe(3));
    const wrong = container.querySelector('[data-pic]:not([data-pic="alif"])') as HTMLButtonElement;
    said.length = 0;
    fireEvent.click(wrong);
    await waitFor(() => expect(said.some((s) => s.lang === 'en' && /try again/i.test(s.text ?? ''))).toBe(true));
    expect(said.some((s) => /wrong|no!/i.test(s.text ?? ''))).toBe(false);
    // The hint names the tapped picture's letter in Arabic, then asks again for the target.
    const tapped = wrong.getAttribute('data-pic')!;
    const at = said.findIndex((s) => s.clipId === `ar-letter-${tapped}`);
    expect(at).toBeGreaterThan(-1);
    expect(said[at]).toMatchObject({ lang: 'ar', text: byId(tapped).nameAr });
    expect(said.findIndex((s) => s.clipId === 'ar-letter-alif')).toBeGreaterThan(at);
    expect(wrong.disabled).toBe(true);
    // Still on the same question: the right picture can be tapped.
    await click(container, '[data-pic="alif"]');
    await click(container, '[data-letter="alif"]');
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onDone.mock.calls[0][0]).toEqual({ correct: 1, total: 2, itemResults: [{ itemId: 'ar:alif', correct: false }] });
  });

  it('lesson given review items runs a short review of exactly those letters', async () => {
    const { container, onDone } = renderLesson(2, { reviewItemIds: ['ar:mim', 'ar:sin'] });
    await waitFor(() => expect(container.querySelector('[data-target-letter="mim"]')).not.toBeNull());
    await click(container, '[data-letter="mim"]');
    // A wrong tap on the second letter, then the right one.
    await waitFor(() => expect(container.querySelector('[data-target-letter="sin"]')).not.toBeNull());
    fireEvent.click(container.querySelector('[data-letter]:not([data-letter="sin"])')!);
    await click(container, '[data-letter="sin"]');
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onDone.mock.calls[0][0]).toEqual({
      correct: 1, total: 2,
      itemResults: [{ itemId: 'ar:mim', correct: true }, { itemId: 'ar:sin', correct: false }],
    });
    expect(container.querySelector('[data-big-letter]')).toBeNull();
  });

  it('forms match at level 5 includes at least one look-alike pair', async () => {
    for (let seed = 0; seed < 50; seed++) {
      let x = seed + 1;
      const rand = () => ((x = (x * 16807) % 2147483647) / 2147483647);
      const pairs = pickFormPairs(5, new Map([['alif', 2], ['mim', 1], ['lam', 1], ['ra', 1], ['waw', 1], ['dal', 1], ['kaf', 1]]), rand);
      expect(pairs.length).toBe(6);
      const groups = pairs.map((p) => p.letter.group);
      expect(new Set(groups).size).toBeLessThan(groups.length);
      expect(new Set(pairs.map((p) => p.letter.id)).size).toBe(6);
      for (const p of pairs) if (!p.letter.connectsLeft) expect(p.kind).toBe('final');
    }
    expect(pickFormPairs(1, new Map()).length).toBe(2);

    const onDone = vi.fn<(r: ActivityResult) => void>();
    const { container } = render(<LetterFormsMatch profileId="p" level={5} lang="en" onDone={onDone} />);
    await waitFor(() => expect(container.querySelectorAll('[data-iso]').length).toBe(6));
    const ids = [...container.querySelectorAll('[data-iso]')].map((b) => b.getAttribute('data-iso')!);
    // One wrong pairing, then every right one.
    fireEvent.click(container.querySelector(`[data-iso="${ids[0]}"]`)!);
    fireEvent.click(container.querySelector(`[data-form="${ids[1]}"]`)!);
    await waitFor(() => expect(said.some((s) => s.lang === 'en' && /try again/i.test(s.text ?? ''))).toBe(true));
    for (const id of ids) {
      fireEvent.click(container.querySelector(`[data-iso="${id}"]`)!);
      fireEvent.click(container.querySelector(`[data-form="${id}"]`)!);
    }
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onDone.mock.calls[0][0]).toMatchObject({ correct: 5, total: 6 });
  });

  it('Arabic text blocks render dir="rtl" and digits as 1 2 3', async () => {
    const { container } = renderLesson(2);
    await waitFor(() => expect(container.querySelector('[data-big-letter]')).not.toBeNull());
    expectArabicRtl(container);
    await click(container, '[data-next]');
    await waitFor(() => expect(container.querySelectorAll('[data-pic]').length).toBe(3));
    expectArabicRtl(container);
    expect(container.querySelector('[data-progress]')!.textContent).toBe('1 / 3');
    cleanup();

    const forms = render(<LetterFormsMatch profileId="p" level={3} lang="en" onDone={() => {}} />);
    await waitFor(() => expect(forms.container.querySelectorAll('[data-form]').length).toBe(4));
    expectArabicRtl(forms.container);
  });

  it('lesson instructions are spoken in English at level 1-2, and include one Arabic phrase followed by English from level 3', async () => {
    const first = renderLesson(1);
    await waitFor(() => expect(said.length).toBeGreaterThan(0));
    expect(said[0]).toMatchObject({ text: 'This is Alif.', lang: 'en' });
    await click(first.container, '[data-next]');
    await waitFor(() => expect(said.some((s) => s.text === 'Which picture starts with Alif?')).toBe(true));
    expect(said.some((s) => s.text === 'اِسْمَعْ' || s.text === 'اِلْمِسْ')).toBe(false);
    cleanup();

    said.length = 0;
    const third = renderLesson(3);
    await waitFor(() => expect(said.length).toBeGreaterThan(1));
    expect(said[0]).toMatchObject({ text: 'اِسْمَعْ', lang: 'ar' });
    expect(said[1]).toMatchObject({ text: 'Listen! This is Alif.', lang: 'en' });
    await click(third.container, '[data-next]');
    await waitFor(() => expect(said.some((s) => s.text === 'اِلْمِسْ')).toBe(true));
    const i = said.findIndex((s) => s.text === 'اِلْمِسْ');
    expect(said[i].lang).toBe('ar');
    expect(said[i + 1]).toMatchObject({ text: 'Touch! Which picture starts with Alif?', lang: 'en' });
    // Praise from level 3: أحسنت, then the English.
    said.length = 0;
    await click(third.container, '[data-pic="alif"]');
    await waitFor(() => expect(said.some((s) => s.clipId === 'ui-ahsanta')).toBe(true));
    const p = said.findIndex((s) => s.clipId === 'ui-ahsanta');
    expect(said[p + 1]).toMatchObject({ text: 'Well done!', lang: 'en' });
  });

  it('a girl at level 3 hears the feminine Arabic phrases (اِسْمَعِي، اِلْمِسِي، أَحْسَنْتِ)', async () => {
    await put('profiles', { ...mkProfile('p'), gender: 'girl' });
    const { container } = renderLesson(3);
    await waitFor(() => expect(said.length).toBeGreaterThan(1));
    expect(said[0]).toMatchObject({ text: 'اِسْمَعِي', lang: 'ar' });
    expect(said[1]).toMatchObject({ text: 'Listen! This is Alif.', lang: 'en' });
    await click(container, '[data-next]');
    await waitFor(() => expect(said.some((s) => s.text === 'اِلْمِسِي')).toBe(true));
    await click(container, '[data-pic="alif"]');
    await waitFor(() => expect(said.some((s) => s.clipId === 'ui-ahsanti' && s.text === 'أَحْسَنْتِ')).toBe(true));
    expect(said.some((s) => s.text === 'اِسْمَعْ' || s.text === 'اِلْمِسْ' || s.clipId === 'ui-ahsanta')).toBe(false);
  });

  it('sounds: hears a syllable clip and taps the matching written syllable', async () => {
    const onDone = vi.fn<(r: ActivityResult) => void>();
    const { container } = render(<ArabicSounds profileId="p" level={2} lang="en" onDone={onDone} />);
    for (let round = 0; round < 4; round++) {
      await waitFor(() => expect(container.querySelector(`[data-round="${round}"]`)).not.toBeNull());
      expect(container.querySelectorAll('[data-syl]').length).toBe(3);
      const target = container.querySelector('[data-round]')!.getAttribute('data-target')!;
      await waitFor(() => expect(said.some((s) => s.clipId === `ar-sound-${target}`)).toBe(true));
      fireEvent.click(container.querySelector(`[data-syl="${target}"]`)!);
    }
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onDone.mock.calls[0][0]).toEqual({ correct: 4, total: 4, itemResults: [] });
  });

  it('placement shows 8 common letters, seeds the recognised ones as box 1 reviews and records that it ran', async () => {
    const onDone = vi.fn<(r: ActivityResult) => void>();
    const { container } = render(<ArabicPlacement profileId="p" level={1} lang="en" onDone={onDone} />);
    expect(PLACEMENT_LETTERS.length).toBe(8);
    for (const id of PLACEMENT_LETTERS) {
      await waitFor(() => expect(container.querySelector(`[data-target-letter="${id}"]`)).not.toBeNull());
      if (id === 'ba' || id === 'mim') fireEvent.click(container.querySelector(`[data-letter="${id}"]`)!);
      else if (id === 'lam') fireEvent.click(container.querySelector(`[data-letter]:not([data-letter="${id}"])`)!);
      else fireEvent.click(container.querySelector('[data-skip]')!);
    }
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onDone.mock.calls[0][0]).toEqual({ correct: 2, total: 8, itemResults: [] });
    expect((await get('reviews', ['p', 'ar:ba']))?.box).toBe(1);
    expect((await get('reviews', ['p', 'ar:mim']))?.box).toBe(1);
    expect(await get('reviews', ['p', 'ar:lam'])).toBeUndefined();
    expect(await get('skills', ['p', 'arabic.placement'])).toBeDefined();
    expect((await get('skills', ['p', 'arabic.letters']))?.level).toBe(1);
  });

  it('first Arabic visit opens the placement once; afterwards the area lists the games without it', async () => {
    go({ name: 'area', profileId: 'p', areaId: 'arabic' });
    const first = render(<AreaPicker profileId="p" areaId="arabic" />);
    await waitFor(() => expect(screen.value).toEqual({ name: 'activity', profileId: 'p', activityId: 'arabic.placement' }));
    first.unmount();

    await putMany([{ store: 'skills', value: { profileId: 'p', skillId: 'arabic.placement', level: 1, upStreak: 0, downStreak: 0 } }]);
    go({ name: 'area', profileId: 'p', areaId: 'arabic' });
    const { container } = render(<AreaPicker profileId="p" areaId="arabic" />);
    await waitFor(() => expect(container.querySelector('[data-activity="arabic.lesson"]')).not.toBeNull());
    expect(container.querySelector('[data-activity="arabic.placement"]')).toBeNull();
    expect(screen.value.name).toBe('area');
  });
});
