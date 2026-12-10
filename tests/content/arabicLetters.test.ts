import { describe, expect, it } from 'vitest';
import {
  ARABIC_LETTERS, englishName, nextLessonLetter, practiceLetters, spokenWord, syllable, unlockedLetterIds,
} from '../../src/content/arabicLetters';

const ZWJ = '\u200D';
const IDS = [
  'alif', 'ba', 'ta', 'tha', 'jim', 'ha', 'kha', 'dal', 'dhal', 'ra', 'zay', 'sin', 'shin', 'sad',
  'dad', 'taa', 'zaa', 'ayn', 'ghayn', 'fa', 'qaf', 'kaf', 'lam', 'mim', 'nun', 'haa', 'waw', 'ya',
];
const BASE = /[ء-ي]/;
const MARK = /[\u064B-\u0652]/;

/**
 * Every letter carries a haraka, except long-vowel letters: alif (not first), alif maqsura,
 * waw after damma and ya after kasra.
 */
function fullyVowelled(word: string): boolean {
  const chars = [...word];
  let prevMarks = '';
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (!BASE.test(c)) return false;
    let marks = '';
    while (i + 1 < chars.length && MARK.test(chars[i + 1])) marks += chars[++i];
    const madd = (c === 'ا' && i > 0) || c === 'ى' || (c === 'و' && prevMarks.includes('ُ')) || (c === 'ي' && prevMarks.includes('ِ'));
    if (!marks && !madd) return false;
    prevMarks = marks;
  }
  return true;
}

const graphemes = (s: string) => [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(s)].length;

describe('Arabic letters', () => {
  it('there are 28 letters, each with 4 forms and at least 3 words with harakat', () => {
    expect(ARABIC_LETTERS.map((l) => l.id)).toEqual(IDS);
    const words = new Set<string>();
    const emojis = new Set<string>();
    for (const l of ARABIC_LETTERS) {
      expect(l.glyph).toBe(l.char);
      expect(l.forms.isolated).toBe(l.char);
      for (const f of [l.forms.initial, l.forms.medial, l.forms.final]) {
        expect(f.replaceAll(ZWJ, '')).toBe(l.char);
      }
      expect(l.forms.final).toBe(ZWJ + l.char);
      expect(MARK.test(l.nameAr)).toBe(true);
      expect(l.words.length).toBeGreaterThanOrEqual(3);
      for (const w of l.words) {
        const first = [...w.word][0];
        if (l.id === 'alif') expect('اأإآ').toContain(first);
        else expect(first).toBe(l.char);
        expect(fullyVowelled(w.word), w.word).toBe(true);
        expect(graphemes(w.emoji), `${w.word} ${w.emoji}`).toBe(1);
        expect(/\p{Extended_Pictographic}/u.test(w.emoji)).toBe(true);
        expect(w.meaningEn.trim()).not.toBe('');
        expect(words.has(w.word), w.word).toBe(false);
        expect(emojis.has(w.emoji), w.emoji).toBe(false);
        words.add(w.word);
        emojis.add(w.emoji);
      }
    }
  });

  it('non-connecting letters (ا د ذ ر ز و) have connectsLeft false', () => {
    const nonConnecting = ARABIC_LETTERS.filter((l) => !l.connectsLeft).map((l) => l.char);
    expect(nonConnecting.sort()).toEqual(['ا', 'د', 'ذ', 'ر', 'ز', 'و'].sort());
    for (const l of ARABIC_LETTERS) {
      if (l.connectsLeft) {
        expect(l.forms.initial).toBe(l.char + ZWJ);
        expect(l.forms.medial).toBe(ZWJ + l.char + ZWJ);
      } else {
        // Joined only from the right: initial looks isolated, medial looks final.
        expect(l.forms.initial).toBe(l.char);
        expect(l.forms.medial).toBe(ZWJ + l.char);
      }
    }
  });

  it('every letter has a distinct English name for speech (ح Haa / ه Ha, ط Taa / ت Ta)', () => {
    const names = ARABIC_LETTERS.map(englishName);
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(28);
    for (const n of names) expect(n).toMatch(/^[A-Za-z]+$/);
    const en = (id: string) => englishName(ARABIC_LETTERS.find((l) => l.id === id)!);
    expect(en('ha')).not.toBe(en('haa'));
    expect(en('ta')).not.toBe(en('taa'));
  });

  it('look-alike shape family ب ت ث ن ي shares one group', () => {
    const g = (id: string) => ARABIC_LETTERS.find((l) => l.id === id)!.group;
    expect(new Set(['ba', 'ta', 'tha', 'nun', 'ya'].map(g)).size).toBe(1);
    expect(g('jim')).toBe(g('kha'));
    expect(g('ba')).not.toBe(g('jim'));
  });

  it('syllables use hamza on alif and the right haraka; spoken words drop the final tanween', () => {
    expect(syllable('ba', 'a')).toBe('بَ');
    expect(syllable('ba', 'i')).toBe('بِ');
    expect(syllable('ba', 'u')).toBe('بُ');
    expect(syllable('alif', 'a')).toBe('أَ');
    expect(syllable('alif', 'i')).toBe('إِ');
    expect(spokenWord('أَرْنَبٌ')).toBe('أَرْنَب');
    expect(spokenWord('دُبٌّ')).toBe('دُبّ');
  });

  it('letters unlock in order: the next one unlocks when the previous one reaches box 1', () => {
    expect(unlockedLetterIds(new Map())).toEqual(['alif']);
    expect(nextLessonLetter(new Map()).id).toBe('alif');
    expect(unlockedLetterIds(new Map([['alif', 0]]))).toEqual(['alif']);
    expect(nextLessonLetter(new Map([['alif', 0]])).id).toBe('alif');
    expect(unlockedLetterIds(new Map([['alif', 1]]))).toEqual(['alif', 'ba']);
    expect(nextLessonLetter(new Map([['alif', 1]])).id).toBe('ba');
    // Placement may seed a later letter: it unlocks the one after it, and is not taught again.
    const seeded = new Map([['ba', 1]]);
    expect(unlockedLetterIds(seeded)).toEqual(['alif', 'ba', 'ta']);
    expect(nextLessonLetter(seeded).id).toBe('alif');
    expect(nextLessonLetter(new Map([['alif', 1], ['ba', 1]])).id).toBe('ta');
  });

  it('practice letters: known ones first, padded in alphabet order', () => {
    expect(practiceLetters(new Map(), 3).map((l) => l.id)).toEqual(['alif', 'ba', 'ta']);
    const ids = practiceLetters(new Map([['mim', 2]]), 2).map((l) => l.id);
    expect(ids).toContain('mim');
    expect(ids.length).toBe(2);
  });
});
