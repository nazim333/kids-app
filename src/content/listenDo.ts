import { listenDoConfig } from '../activities/levels';
import type { Gender, Lang } from '../data/types';
import { shuffle } from './arabicLetters';

/**
 * Listen and do: a room of things and a spoken chain of 1–5 instructions ("First, colour the hat
 * blue, then put the cat on the chair, then tap the door."), in English or in Arabic (fusha, fully
 * vowelled, imperatives masculine for a boy or unknown and feminine for a girl). Pure functions.
 */

export type SceneObjectId =
  | 'cat' | 'fish' | 'teddy' | 'book'
  | 'ball' | 'hat' | 'star' | 'cup'
  | 'chair' | 'box' | 'bed' | 'basket'
  | 'door' | 'window' | 'clock' | 'flower';

export type ColorId = 'red' | 'blue' | 'green' | 'yellow';

/** thing: can be moved; colorable: can be coloured and moved; place: things go on/in it; fixed: tap only. */
export type ObjectKind = 'thing' | 'colorable' | 'place' | 'fixed';

export interface SceneObject {
  id: SceneObjectId;
  kind: ObjectKind;
  /** Emoji picture (colourable things are drawn as SVG instead). */
  emoji?: string;
  en: string;
  /** Definite and accusative, as the object of the verb ("القِطَّةَ"). */
  ar: string;
  arGender: 'm' | 'f';
  /** For places: the preposition and the definite genitive noun after it. */
  place?: { en: 'on' | 'in'; ar: 'عَلَى' | 'فِي'; arGen: string };
}

export interface Scene { objects: SceneObject[] }

export interface Step { verb: 'tap' | 'color' | 'move'; target: SceneObjectId; color?: ColorId; to?: SceneObjectId }

export interface ColorDef {
  id: ColorId;
  en: string;
  hex: string;
  /** The colour's name said on its own (masculine, as in "اللَّوْن"). */
  ar: string;
  /** Definite genitive after "بِاللَّوْنِ" ("with the colour red"). */
  arGen: string;
}

export const COLORS: ColorDef[] = [
  { id: 'red', en: 'red', hex: '#e63946', ar: 'أَحْمَر', arGen: 'الأَحْمَرِ' },
  { id: 'blue', en: 'blue', hex: '#1d4ed8', ar: 'أَزْرَق', arGen: 'الأَزْرَقِ' },
  { id: 'green', en: 'green', hex: '#2a9d48', ar: 'أَخْضَر', arGen: 'الأَخْضَرِ' },
  { id: 'yellow', en: 'yellow', hex: '#ffc300', ar: 'أَصْفَر', arGen: 'الأَصْفَرِ' },
];

export const OBJECTS: SceneObject[] = [
  { id: 'cat', kind: 'thing', emoji: '\u{1F431}', en: 'cat', ar: 'القِطَّةَ', arGender: 'f' },
  { id: 'fish', kind: 'thing', emoji: '\u{1F41F}', en: 'fish', ar: 'السَّمَكَةَ', arGender: 'f' },
  { id: 'teddy', kind: 'thing', emoji: '\u{1F9F8}', en: 'teddy bear', ar: 'الدُّبَّ', arGender: 'm' },
  { id: 'book', kind: 'thing', emoji: '\u{1F4D6}', en: 'book', ar: 'الكِتَابَ', arGender: 'm' },
  { id: 'ball', kind: 'colorable', en: 'ball', ar: 'الكُرَةَ', arGender: 'f' },
  { id: 'hat', kind: 'colorable', en: 'hat', ar: 'القُبَّعَةَ', arGender: 'f' },
  { id: 'star', kind: 'colorable', en: 'star', ar: 'النَّجْمَةَ', arGender: 'f' },
  { id: 'cup', kind: 'colorable', en: 'cup', ar: 'الكُوبَ', arGender: 'm' },
  { id: 'chair', kind: 'place', emoji: '\u{1FA91}', en: 'chair', ar: 'الكُرْسِيَّ', arGender: 'm', place: { en: 'on', ar: 'عَلَى', arGen: 'الكُرْسِيِّ' } },
  { id: 'box', kind: 'place', emoji: '\u{1F4E6}', en: 'box', ar: 'الصُّنْدُوقَ', arGender: 'm', place: { en: 'in', ar: 'فِي', arGen: 'الصُّنْدُوقِ' } },
  { id: 'bed', kind: 'place', emoji: '\u{1F6CF}\u{FE0F}', en: 'bed', ar: 'السَّرِيرَ', arGender: 'm', place: { en: 'on', ar: 'عَلَى', arGen: 'السَّرِيرِ' } },
  { id: 'basket', kind: 'place', emoji: '\u{1F9FA}', en: 'basket', ar: 'السَّلَّةَ', arGender: 'f', place: { en: 'in', ar: 'فِي', arGen: 'السَّلَّةِ' } },
  { id: 'door', kind: 'fixed', emoji: '\u{1F6AA}', en: 'door', ar: 'البَابَ', arGender: 'm' },
  { id: 'window', kind: 'fixed', emoji: '\u{1FA9F}', en: 'window', ar: 'النَّافِذَةَ', arGender: 'f' },
  { id: 'clock', kind: 'fixed', emoji: '\u{23F0}', en: 'clock', ar: 'السَّاعَةَ', arGender: 'f' },
  { id: 'flower', kind: 'fixed', emoji: '\u{1F337}', en: 'flower', ar: 'الوَرْدَةَ', arGender: 'f' },
];

const KINDS: ObjectKind[] = ['thing', 'colorable', 'place', 'fixed'];

export const objectById = (id: SceneObjectId): SceneObject => {
  const o = OBJECTS.find((x) => x.id === id);
  if (!o) throw new Error(`Unknown listen-and-do object "${id}"`);
  return o;
};
export const colorById = (id: ColorId): ColorDef => {
  const c = COLORS.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown listen-and-do colour "${id}"`);
  return c;
};
export const isMovable = (o: SceneObject) => o.kind === 'thing' || o.kind === 'colorable';

/** A room for this level: 2 of each kind of object, then more at random, in a random order. */
export function makeScene(level: number, rand: () => number = Math.random): Scene {
  const { objects } = listenDoConfig(level);
  const picked: SceneObject[] = [];
  const rest: SceneObject[] = [];
  for (const k of KINDS) {
    const of = shuffle(OBJECTS.filter((o) => o.kind === k), rand);
    picked.push(...of.slice(0, 2));
    rest.push(...of.slice(2));
  }
  picked.push(...shuffle(rest, rand).slice(0, objects - picked.length));
  return { objects: shuffle(picked, rand) };
}

const pick = <T>(items: T[], rand: () => number): T => items[Math.floor(rand() * items.length)];

/**
 * The steps for this level: tap or colour (from level 3 also "put X on/in Y"). Each thing is the
 * target of one step at most, and a place something is put on is never itself a target.
 */
export function makeSteps(level: number, scene: Scene, rand: () => number = Math.random): Step[] {
  const cfg = listenDoConfig(level);
  const steps: Step[] = [];
  const used = new Set<SceneObjectId>();
  const free = (f: (o: SceneObject) => boolean) => scene.objects.filter((o) => !used.has(o.id) && f(o));
  while (steps.length < cfg.steps) {
    const options: (() => Step)[] = [];
    const tappable = free(() => true);
    if (tappable.length) options.push(() => ({ verb: 'tap', target: pick(tappable, rand).id }));
    const colorable = free((o) => o.kind === 'colorable');
    if (colorable.length) options.push(() => ({ verb: 'color', target: pick(colorable, rand).id, color: pick(COLORS, rand).id }));
    const movable = free(isMovable);
    const places = free((o) => o.kind === 'place');
    if (cfg.move && movable.length && places.length) {
      options.push(() => ({ verb: 'move', target: pick(movable, rand).id, to: pick(places, rand).id }));
    }
    if (!options.length) throw new Error(`A room of ${scene.objects.length} objects is too small for ${cfg.steps} steps`);
    const step = pick(options, rand)();
    used.add(step.target);
    if (step.to) used.add(step.to);
    steps.push(step);
  }
  return steps;
}

/** Imperatives addressed to the child, as said before "ال" (the sukun becomes a kasra to join the words). */
/** `tapJoined`: after ثُمَّ the hamzat al-wasl of اِلْمِسْ is silent and written bare (ثُمَّ الْمِسِ). */
const VERBS = {
  boy: { tap: 'اِلْمِسِ', tapJoined: 'الْمِسِ', color: 'لَوِّنِ', move: 'ضَعِ' },
  girl: { tap: 'اِلْمِسِي', tapJoined: 'الْمِسِي', color: 'لَوِّنِي', move: 'ضَعِي' },
};

function phrase(s: Step, lang: Lang, gender?: Gender, joined = false): string {
  const o = objectById(s.target);
  const to = s.to ? objectById(s.to) : undefined;
  if (s.verb === 'move' && !to?.place) throw new Error(`"${s.to}" is not a place`);
  if (s.verb === 'color' && !s.color) throw new Error('A colouring step needs a colour');
  if (lang === 'ar') {
    const v = VERBS[gender === 'girl' ? 'girl' : 'boy'];
    if (s.verb === 'tap') return `${joined ? v.tapJoined : v.tap} ${o.ar}`;
    if (s.verb === 'color') return `${v.color} ${o.ar} بِاللَّوْنِ ${colorById(s.color!).arGen}`;
    return `${v.move} ${o.ar} ${to!.place!.ar} ${to!.place!.arGen}`;
  }
  if (s.verb === 'tap') return `tap the ${o.en}`;
  if (s.verb === 'color') return `colour the ${o.en} ${colorById(s.color!).en}`;
  return `put the ${o.en} ${to!.place!.en} the ${to!.en}`;
}

/**
 * The words for the steps: `parts` one per step ("First, tap the door", "then …"; Arabic
 * "أَوَّلًا، …", "ثُمَّ …") and `spoken`, the whole sentence. One step is said on its own ("Tap the door.").
 */
export function describeSteps(steps: Step[], _scene: Scene, lang: Lang, gender?: Gender): { parts: string[]; spoken: string } {
  if (lang === 'ar') {
    const parts = steps.length === 1
      ? [phrase(steps[0], lang, gender)]
      : steps.map((s, i) => (i === 0 ? `أَوَّلًا، ${phrase(s, lang, gender)}` : `ثُمَّ ${phrase(s, lang, gender, true)}`));
    return { parts, spoken: `${parts.join('، ')}.` };
  }
  const raw = steps.map((s) => phrase(s, lang, gender));
  const parts = raw.length === 1
    ? [raw[0][0].toUpperCase() + raw[0].slice(1)]
    : raw.map((p, i) => (i === 0 ? `First, ${p}` : `then ${p}`));
  return { parts, spoken: `${parts.join(', ')}.` };
}

/** Steps for this level in `scene`, and the instruction to say (`gender` picks the Arabic verb forms). */
export function makeInstruction(
  level: number, scene: Scene, lang: Lang, rand: () => number = Math.random, gender?: Gender,
): { steps: Step[]; spoken: string; parts: string[] } {
  const steps = makeSteps(level, scene, rand);
  return { steps, ...describeSteps(steps, scene, lang, gender) };
}

export const sameStep = (a: Step, b: Step): boolean =>
  a.verb === b.verb && a.target === b.target && a.color === b.color && a.to === b.to;

/** Correct only when exactly these steps were done, all of them, in this order. */
export function followsSteps(steps: Step[], done: Step[]): boolean {
  return steps.length === done.length && steps.every((s, i) => sameStep(s, done[i]));
}
