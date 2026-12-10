/**
 * The 28 Arabic letters in alphabet order, with their joined forms and first picture words.
 * Ids are fixed for all tasks (review items are `ar:<id>`, clips `ar-letter-<id>` / `ar-sound-<id>-<h>`).
 * Words are fusha with full harakat, written with the indefinite tanween; `spokenWord` gives the pause form.
 */

export interface ArabicWord {
  /** With full harakat. */
  word: string;
  /** One picture. */
  emoji: string;
  meaningEn: string;
}

export interface ArabicLetter {
  id: string;
  char: string;
  /** Same as `char` (older name, used by clip ids and parent screens). */
  glyph: string;
  /** English spelling of the name, for parent screens. */
  name: string;
  /** Name for English speech, distinct for every letter (ح Haa / ه Ha, ط Taa / ت Ta, ظ Dhaa). */
  nameEn: string;
  /** Arabic name with harakat, e.g. بَاء (speech fallback for the name clip). */
  nameAr: string;
  /** Display forms, joined with ZWJ (U+200D). */
  forms: { isolated: string; initial: string; medial: string; final: string };
  /** False for ا د ذ ر ز و: they never join to the next letter. */
  connectsLeft: boolean;
  /** Shape family: letters of one group look alike (ب ت ث ن ي share the same tooth body). */
  group: number;
  words: ArabicWord[];
}

export type Haraka = 'a' | 'i' | 'u';

const ZWJ = '\u200D';
const NON_CONNECTING = new Set(['ا', 'د', 'ذ', 'ر', 'ز', 'و']);

/** Names English speech says distinctly (the parent-screen 
ame keeps the dotted spelling). */
const EN_NAMES: Record<string, string> = {
  alif: 'Alif', ba: 'Ba', ta: 'Ta', tha: 'Tha', jim: 'Jeem', ha: 'Haa', kha: 'Kha', dal: 'Dal', dhal: 'Dhal',
  ra: 'Ra', zay: 'Zay', sin: 'Seen', shin: 'Sheen', sad: 'Saad', dad: 'Daad', taa: 'Taa', zaa: 'Dhaa',
  ayn: 'Ayn', ghayn: 'Ghayn', fa: 'Fa', qaf: 'Qaf', kaf: 'Kaf', lam: 'Lam', mim: 'Meem', nun: 'Noon',
  haa: 'Ha', waw: 'Waw', ya: 'Ya',
};

function letter(
  id: string, char: string, name: string, nameAr: string, group: number,
  words: [word: string, emoji: string, meaningEn: string][],
): ArabicLetter {
  const connectsLeft = !NON_CONNECTING.has(char);
  const nameEn = EN_NAMES[id];
  if (!nameEn) throw new Error(`No English name for letter "${id}"`);
  return {
    id, char, glyph: char, name, nameEn, nameAr, group, connectsLeft,
    forms: connectsLeft
      ? { isolated: char, initial: char + ZWJ, medial: ZWJ + char + ZWJ, final: ZWJ + char }
      : { isolated: char, initial: char, medial: ZWJ + char, final: ZWJ + char },
    words: words.map(([word, emoji, meaningEn]) => ({ word, emoji, meaningEn })),
  };
}

export const ARABIC_LETTERS: ArabicLetter[] = [
  letter('alif', 'ا', 'Alif', 'أَلِف', 1, [['أَرْنَبٌ', '🐇', 'rabbit'], ['أَسَدٌ', '🦁', 'lion'], ['أَنَانَاسٌ', '🍍', 'pineapple']]),
  letter('ba', 'ب', 'Ba', 'بَاء', 2, [['بَطَّةٌ', '🦆', 'duck'], ['بَقَرَةٌ', '🐄', 'cow'], ['بَيْتٌ', '🏠', 'house']]),
  letter('ta', 'ت', 'Ta', 'تَاء', 2, [['تُفَّاحَةٌ', '🍎', 'apple'], ['تِمْسَاحٌ', '🐊', 'crocodile'], ['تَاجٌ', '👑', 'crown']]),
  letter('tha', 'ث', 'Tha', 'ثَاء', 2, [['ثَعْلَبٌ', '🦊', 'fox'], ['ثَلْجٌ', '❄️', 'snow'], ['ثُومٌ', '🧄', 'garlic']]),
  letter('jim', 'ج', 'Jim', 'جِيم', 3, [['جَمَلٌ', '🐫', 'camel'], ['جَزَرَةٌ', '🥕', 'carrot'], ['جَبَلٌ', '⛰️', 'mountain']]),
  letter('ha', 'ح', 'Ḥa', 'حَاء', 3, [['حِصَانٌ', '🐴', 'horse'], ['حَلِيبٌ', '🥛', 'milk'], ['حُوتٌ', '🐋', 'whale']]),
  letter('kha', 'خ', 'Kha', 'خَاء', 3, [['خَرُوفٌ', '🐑', 'sheep'], ['خُبْزٌ', '🍞', 'bread'], ['خِيَارٌ', '🥒', 'cucumber']]),
  letter('dal', 'د', 'Dal', 'دَال', 4, [['دُبٌّ', '🐻', 'bear'], ['دَجَاجَةٌ', '🐔', 'hen'], ['دَرَّاجَةٌ', '🚲', 'bicycle']]),
  letter('dhal', 'ذ', 'Dhal', 'ذَال', 4, [['ذِئْبٌ', '🐺', 'wolf'], ['ذُرَةٌ', '🌽', 'corn'], ['ذُبَابَةٌ', '🪰', 'fly']]),
  letter('ra', 'ر', 'Ra', 'رَاء', 5, [['رَجُلٌ', '👨', 'man'], ['رُوبُوتٌ', '🤖', 'robot'], ['رِيشَةٌ', '🪶', 'feather']]),
  letter('zay', 'ز', 'Zay', 'زَاي', 5, [['زَرَافَةٌ', '🦒', 'giraffe'], ['زَهْرَةٌ', '🌸', 'flower'], ['زَيْتُونٌ', '🫒', 'olives']]),
  letter('sin', 'س', 'Sin', 'سِين', 6, [['سَمَكَةٌ', '🐟', 'fish'], ['سَيَّارَةٌ', '🚗', 'car'], ['سُلَحْفَاةٌ', '🐢', 'turtle']]),
  letter('shin', 'ش', 'Shin', 'شِين', 6, [['شَمْسٌ', '☀️', 'sun'], ['شَجَرَةٌ', '🌳', 'tree'], ['شَمْعَةٌ', '🕯️', 'candle']]),
  letter('sad', 'ص', 'Ṣad', 'صَاد', 7, [['صَارُوخٌ', '🚀', 'rocket'], ['صَابُونٌ', '🧼', 'soap'], ['صُنْدُوقٌ', '📦', 'box']]),
  letter('dad', 'ض', 'Ḍad', 'ضَاد', 7, [['ضِفْدَعٌ', '🐸', 'frog'], ['ضِرْسٌ', '🦷', 'molar tooth'], ['ضَبٌّ', '🦎', 'lizard']]),
  letter('taa', 'ط', 'Ṭa', 'طَاء', 8, [['طَائِرَةٌ', '✈️', 'aeroplane'], ['طَبْلٌ', '🥁', 'drum'], ['طَاوُوسٌ', '🦚', 'peacock']]),
  letter('zaa', 'ظ', 'Ẓa', 'ظَاء', 8, [['ظَرْفٌ', '✉️', 'envelope'], ['ظَبْيٌ', '🦌', 'gazelle'], ['ظُفْرٌ', '💅', 'fingernail']]),
  letter('ayn', 'ع', 'Ayn', 'عَيْن', 9, [['عِنَبٌ', '🍇', 'grapes'], ['عَيْنٌ', '👁️', 'eye'], ['عَنْكَبُوتٌ', '🕷️', 'spider']]),
  letter('ghayn', 'غ', 'Ghayn', 'غَيْن', 9, [['غَيْمَةٌ', '☁️', 'cloud'], ['غُورِيلَّا', '🦍', 'gorilla'], ['غَوَّاصٌ', '🤿', 'diver']]),
  letter('fa', 'ف', 'Fa', 'فَاء', 10, [['فِيلٌ', '🐘', 'elephant'], ['فَرَاشَةٌ', '🦋', 'butterfly'], ['فَرَاوِلَةٌ', '🍓', 'strawberry']]),
  letter('qaf', 'ق', 'Qaf', 'قَاف', 10, [['قِطَّةٌ', '🐱', 'cat'], ['قَمَرٌ', '🌕', 'moon'], ['قِرْدٌ', '🐒', 'monkey']]),
  letter('kaf', 'ك', 'Kaf', 'كَاف', 11, [['كَلْبٌ', '🐶', 'dog'], ['كُرَةٌ', '⚽', 'ball'], ['كِتَابٌ', '📖', 'book']]),
  letter('lam', 'ل', 'Lam', 'لَام', 12, [['لَيْمُونٌ', '🍋', 'lemon'], ['لِسَانٌ', '👅', 'tongue'], ['لُعْبَةٌ', '🧸', 'toy']]),
  letter('mim', 'م', 'Mim', 'مِيم', 13, [['مَوْزٌ', '🍌', 'banana'], ['مِفْتَاحٌ', '🔑', 'key'], ['مَسْجِدٌ', '🕌', 'mosque']]),
  letter('nun', 'ن', 'Nun', 'نُون', 2, [['نَحْلَةٌ', '🐝', 'bee'], ['نَجْمَةٌ', '⭐', 'star'], ['نَمِرٌ', '🐯', 'tiger']]),
  letter('haa', 'ه', 'Ha', 'هَاء', 14, [['هَاتِفٌ', '📱', 'phone'], ['هَدِيَّةٌ', '🎁', 'present'], ['هِلَالٌ', '🌙', 'crescent moon']]),
  letter('waw', 'و', 'Waw', 'وَاو', 15, [['وَرْدَةٌ', '🌹', 'rose'], ['وَلَدٌ', '👦', 'boy'], ['وَرَقَةٌ', '🍃', 'leaf']]),
  letter('ya', 'ي', 'Ya', 'يَاء', 2, [['يَدٌ', '✋', 'hand'], ['يَقْطِينٌ', '🎃', 'pumpkin'], ['يَخْتٌ', '🛥️', 'yacht']]),
];

export function letterById(id: string): ArabicLetter | undefined {
  return ARABIC_LETTERS.find((l) => l.id === id);
}

/** The letter name for English speech; distinct for every letter. */
export function englishName(l: ArabicLetter): string {
  return l.nameEn;
}

const HARAKA_MARK: Record<Haraka, string> = { a: '\u064E', i: '\u0650', u: '\u064F' };

/** A short syllable such as بَ / بِ / بُ. Alif carries a hamza: أَ / إِ / أُ. */
export function syllable(letterId: string, h: Haraka): string {
  const l = letterById(letterId);
  if (!l) throw new Error(`Unknown letter "${letterId}"`);
  const base = l.id === 'alif' ? (h === 'i' ? 'إ' : 'أ') : l.char;
  return base + HARAKA_MARK[h];
}

/** The word as said on its own (pause form): the final tanween is not pronounced. */
export function spokenWord(word: string): string {
  return word.replace(/[\u064B-\u064D](\u0651?)$/u, '$1').replace(/\u0651[\u064B-\u064D]$/u, '\u0651');
}

/** Box per letter id (from review items `ar:<id>`); a letter never seen is absent. */
export type LetterBoxes = Map<string, number>;

const known = (boxes: LetterBoxes, id: string) => (boxes.get(id) ?? -1) >= 1;

/**
 * A letter is open once the letter before it was reviewed correctly once (box ≥ 1); Alif is always
 * open, and so is a letter already known (seeded by the placement).
 */
export function unlockedLetterIds(boxes: LetterBoxes): string[] {
  return ARABIC_LETTERS
    .filter((l, i) => i === 0 || known(boxes, l.id) || known(boxes, ARABIC_LETTERS[i - 1].id))
    .map((l) => l.id);
}

/** The letter for a new lesson: the first open letter not yet known, else the weakest open one. */
export function nextLessonLetter(boxes: LetterBoxes): ArabicLetter {
  const open = unlockedLetterIds(boxes).map((id) => letterById(id)!);
  const fresh = open.find((l) => !known(boxes, l.id));
  if (fresh) return fresh;
  return open.reduce((best, l) => ((boxes.get(l.id) ?? 0) < (boxes.get(best.id) ?? 0) ? l : best));
}

/**
 * `n` letters to practise with: known ones (box ≥ 1, a random choice if there are more), then the
 * other open letters, then the rest in alphabet order.
 */
export function practiceLetters(boxes: LetterBoxes, n: number, rand: () => number = Math.random): ArabicLetter[] {
  const knownOnes = shuffle(ARABIC_LETTERS.filter((l) => known(boxes, l.id)), rand);
  const open = new Set(unlockedLetterIds(boxes));
  const rest = [
    ...ARABIC_LETTERS.filter((l) => open.has(l.id) && !known(boxes, l.id)),
    ...ARABIC_LETTERS.filter((l) => !open.has(l.id) && !known(boxes, l.id)),
  ];
  return [...knownOnes, ...rest].slice(0, n);
}

/** Fisher–Yates on a copy. */
export function shuffle<T>(items: T[], rand: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
