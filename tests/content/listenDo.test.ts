import { describe, expect, it } from 'vitest';
import { listenDoConfig } from '../../src/activities/levels';
import {
  COLORS, describeSteps, followsSteps, makeInstruction, makeScene, makeSteps, OBJECTS, type Scene, type Step,
} from '../../src/content/listenDo';

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const HARAKAT = /[ً-ْ]/;
const strip = (t: string) => t.replace(/[ً-ْٰ]/g, '');
const obj = (id: string) => OBJECTS.find((o) => o.id === id)!;
/** A fixed room for the sentence tests. */
const ROOM: Scene = { objects: ['cat', 'hat', 'ball', 'chair', 'box', 'door', 'fish', 'star'].map(obj) };
const THREE: Step[] = [
  { verb: 'color', target: 'hat', color: 'blue' },
  { verb: 'move', target: 'cat', to: 'chair' },
  { verb: 'tap', target: 'door' },
];

describe('listen and do: instructions', () => {
  it('level 1 gives 1 step and level 10 gives 5 steps', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const r = seeded(seed);
      expect(makeInstruction(1, makeScene(1, r), 'en', r).steps).toHaveLength(1);
      expect(makeInstruction(10, makeScene(10, r), 'en', r).steps).toHaveLength(5);
    }
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((l) => listenDoConfig(l).steps)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect(listenDoConfig(0).steps).toBe(1);
    expect(listenDoConfig(99).steps).toBe(5);
  });

  it('a room has 8–12 objects (8 at level 1, 12 at level 9–10), with places, colourable and movable things', () => {
    for (let level = 1; level <= 10; level++) {
      for (let seed = 1; seed <= 20; seed++) {
        const s = makeScene(level, seeded(seed));
        expect(s.objects).toHaveLength(listenDoConfig(level).objects);
        expect(new Set(s.objects.map((o) => o.id)).size).toBe(s.objects.length);
        expect(s.objects.filter((o) => o.kind === 'place').length).toBeGreaterThanOrEqual(2);
        expect(s.objects.filter((o) => o.kind === 'colorable').length).toBeGreaterThanOrEqual(2);
        expect(s.objects.filter((o) => o.kind === 'thing').length).toBeGreaterThanOrEqual(2);
      }
    }
    expect(listenDoConfig(1).objects).toBe(8);
    expect(listenDoConfig(10).objects).toBe(12);
  });

  it('steps are possible in the room: colour only colourable things, move things onto/into places, each thing used once', () => {
    let moves = 0;
    for (let level = 1; level <= 10; level++) {
      for (let seed = 1; seed <= 40; seed++) {
        const r = seeded(seed * 31 + level);
        const scene = makeScene(level, r);
        const steps = makeSteps(level, scene, r);
        const ids = scene.objects.map((o) => o.id);
        const targets = steps.map((s) => s.target);
        expect(new Set(targets).size).toBe(targets.length);
        for (const s of steps) {
          expect(ids).toContain(s.target);
          const o = obj(s.target);
          if (s.verb === 'color') {
            expect(o.kind).toBe('colorable');
            expect(COLORS.map((c) => c.id)).toContain(s.color);
          }
          if (s.verb === 'move') {
            moves++;
            expect(level).toBeGreaterThanOrEqual(3);
            expect(['thing', 'colorable']).toContain(o.kind);
            expect(ids).toContain(s.to);
            expect(obj(s.to!).kind).toBe('place');
            expect(targets).not.toContain(s.to);
          }
        }
      }
    }
    expect(moves).toBeGreaterThan(0);
  });

  it('is deterministic for the same random source', () => {
    const a = seeded(9);
    const b = seeded(9);
    const sa = makeScene(7, a);
    const sb = makeScene(7, b);
    expect(sa.objects.map((o) => o.id)).toEqual(sb.objects.map((o) => o.id));
    expect(makeInstruction(7, sa, 'en', a)).toEqual(makeInstruction(7, sb, 'en', b));
  });

  it('spoken text in English uses "First… then… then…"', () => {
    expect(describeSteps(THREE, ROOM, 'en').spoken).toBe('First, colour the hat blue, then put the cat on the chair, then tap the door.');
    expect(describeSteps([{ verb: 'tap', target: 'door' }], ROOM, 'en').spoken).toBe('Tap the door.');
    expect(describeSteps([{ verb: 'move', target: 'fish', to: 'box' }], ROOM, 'en').spoken).toBe('Put the fish in the box.');
    expect(describeSteps(THREE, ROOM, 'en').parts).toEqual(['First, colour the hat blue', 'then put the cat on the chair', 'then tap the door']);
  });

  it('spoken text in Arabic uses أولاً and ثم and names each object', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = seeded(seed);
      const scene = makeScene(9, r);
      const { steps, spoken } = makeInstruction(9, scene, 'ar', r);
      expect(spoken.startsWith('أَوَّلًا، ')).toBe(true);
      expect(strip(spoken)).toContain('أولا');
      expect(spoken.split('ثُمَّ ').length - 1).toBe(steps.length - 1);
      for (const s of steps) {
        expect(spoken).toContain(obj(s.target).ar);
        if (s.to) expect(spoken).toContain(obj(s.to).place!.arGen);
      }
      expect(HARAKAT.test(spoken)).toBe(true);
    }
    // One step: no "first".
    expect(describeSteps([{ verb: 'tap', target: 'door' }], ROOM, 'ar').spoken).toBe('اِلْمِسِ البَابَ.');
  });

  it('Arabic imperatives are masculine for a boy (or unknown) and feminine for a girl', () => {
    const boy = 'أَوَّلًا، لَوِّنِ القُبَّعَةَ بِاللَّوْنِ الأَزْرَقِ، ثُمَّ ضَعِ القِطَّةَ عَلَى الكُرْسِيِّ، ثُمَّ الْمِسِ البَابَ.';
    const girl = 'أَوَّلًا، لَوِّنِي القُبَّعَةَ بِاللَّوْنِ الأَزْرَقِ، ثُمَّ ضَعِي القِطَّةَ عَلَى الكُرْسِيِّ، ثُمَّ الْمِسِي البَابَ.';
    expect(describeSteps(THREE, ROOM, 'ar', 'boy').spoken).toBe(boy);
    expect(describeSteps(THREE, ROOM, 'ar').spoken).toBe(boy);
    expect(describeSteps(THREE, ROOM, 'ar', 'girl').spoken).toBe(girl);
    expect(describeSteps([{ verb: 'move', target: 'fish', to: 'box' }], ROOM, 'ar', 'girl').spoken).toBe('ضَعِي السَّمَكَةَ فِي الصُّنْدُوقِ.');
    expect(describeSteps([{ verb: 'color', target: 'ball', color: 'red' }], ROOM, 'ar', 'girl').spoken).toBe('لَوِّنِي الكُرَةَ بِاللَّوْنِ الأَحْمَرِ.');
    // "Touch" opening the sentence (or after أَوَّلًا،) keeps the kasra on its hamzat al-wasl;
    // after ثُمَّ the hamzat al-wasl is silent and written bare.
    const taps = describeSteps([{ verb: 'tap', target: 'door' }, { verb: 'tap', target: 'star' }], ROOM, 'ar', 'girl').spoken;
    expect(taps).toBe('أَوَّلًا، اِلْمِسِي البَابَ، ثُمَّ الْمِسِي النَّجْمَةَ.');
    for (const g of ['boy', 'girl'] as const) {
      for (let seed = 1; seed <= 20; seed++) {
        const r = seeded(seed);
        expect(makeInstruction(9, makeScene(9, r), 'ar', r, g).spoken).not.toContain('ثُمَّ اِلْمِسِ');
      }
    }
    // Same steps, either language: the language only changes the words.
    const r1 = seeded(4);
    const r2 = seeded(4);
    expect(makeInstruction(5, ROOM, 'ar', r1, 'girl').steps).toEqual(makeInstruction(5, ROOM, 'en', r2).steps);
  });

  it('every object and colour has fully vowelled Arabic; feminine nouns end in taa marbuta', () => {
    for (const o of OBJECTS) {
      expect(HARAKAT.test(o.ar), o.id).toBe(true);
      expect(o.ar.startsWith('ال'), o.id).toBe(true);
      expect(strip(o.ar).endsWith('ة'), o.id).toBe(o.arGender === 'f');
      if (o.kind === 'place') expect(HARAKAT.test(o.place!.arGen), o.id).toBe(true);
    }
    for (const c of COLORS) {
      expect(HARAKAT.test(c.ar)).toBe(true);
      expect(HARAKAT.test(c.arGen)).toBe(true);
    }
  });

  it('only all the steps in the right order is correct', () => {
    expect(followsSteps(THREE, THREE)).toBe(true);
    expect(followsSteps(THREE, [THREE[1], THREE[0], THREE[2]])).toBe(false);
    expect(followsSteps(THREE, THREE.slice(0, 2))).toBe(false);
    expect(followsSteps(THREE, [...THREE, { verb: 'tap', target: 'star' }])).toBe(false);
    expect(followsSteps(THREE, [{ ...THREE[0], color: 'red' }, THREE[1], THREE[2]])).toBe(false);
    expect(followsSteps(THREE, [THREE[0], { ...THREE[1], to: 'box' }, THREE[2]])).toBe(false);
  });
});
