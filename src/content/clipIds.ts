import { ARABIC_LETTERS } from './arabicLetters';

export type ClipGroup = 'arabic-letters' | 'arabic-sounds' | 'english-sounds' | 'praise';

export const CLIP_GROUP_NAMES: Record<ClipGroup, string> = {
  'arabic-letters': 'Arabic letter names',
  'arabic-sounds': 'Arabic letter sounds (with harakat)',
  'english-sounds': 'English letter sounds',
  praise: 'Praise and instructions',
};

const HARAKAT = [
  { id: 'a', mark: 'َ' }, // fatha
  { id: 'i', mark: 'ِ' }, // kasra
  { id: 'u', mark: 'ُ' }, // damma
  { id: 'sukun', mark: 'ْ' },
] as const;

const ENGLISH_SOUNDS = [...'abcdefghijklmnopqrstuvwxyz', 'sh', 'ch', 'th', 'ng', 'ck'];

/** Every recorded sound clip the app plays (a later task generates the files from this list). */
export const CLIP_IDS: { id: string; label: string; group: ClipGroup }[] = [
  ...ARABIC_LETTERS.map((l) => ({ id: `ar-letter-${l.id}`, label: `${l.glyph} ${l.name} — letter name`, group: 'arabic-letters' as const })),
  ...ARABIC_LETTERS.flatMap((l) =>
    HARAKAT.map((h) => ({ id: `ar-sound-${l.id}-${h.id}`, label: `${l.glyph}${h.mark}`, group: 'arabic-sounds' as const }))),
  ...ENGLISH_SOUNDS.map((g) => ({ id: `en-sound-${g}`, label: `"${g}" — sound`, group: 'english-sounds' as const })),
  { id: 'ui-well-done', label: 'Well done!', group: 'praise' },
  { id: 'ui-try-again', label: 'Try again', group: 'praise' },
  { id: 'ui-ahsanta', label: 'أَحْسَنْتَ — Well done! (Arabic, to a boy)', group: 'praise' },
  { id: 'ui-ahsanti', label: 'أَحْسَنْتِ — Well done! (Arabic, to a girl)', group: 'praise' },
  { id: 'ui-try-again-ar', label: 'حاول مرة أخرى — Try again (Arabic)', group: 'praise' },
];
