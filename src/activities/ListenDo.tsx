import { useEffect, useRef, useState } from 'preact/hooks';
import {
  COLORS, type ColorId, colorById, describeSteps, makeScene, makeSteps, objectById, sameStep,
  type Scene, type SceneObject, type SceneObjectId, type Step,
} from '../content/listenDo';
import type { Lang } from '../data/types';
import { Ar } from '../ui/ArabicText';
import { LoadError } from '../ui/LoadError';
import { ARABIC_PHRASES_FROM, praise, ReplayButton, useArabicSetup, type Utt, useVoice } from './arabicKit';
import { listenDoConfig } from './levels';
import { finishAfter, type GameProps, RoundDots, useTimers, WELL_DONE } from './memoryKit';

/** Instructions in one game (4 of 5 right moves the level up). */
export const LISTEN_ROUNDS = 5;
/** Up to this level the child may hear the instruction again. */
export const REPLAY_MAX_LEVEL = 3;
/** Each step of the hint stays highlighted at least this long. */
const HINT_STEP_MS = 1400;

export interface ListenRound { scene: Scene; steps: Step[] }

/** All the rounds of one game (a fresh room for each), drawn up front from `rand`. */
export function makeRounds(level: number, rand: () => number = Math.random): ListenRound[] {
  return Array.from({ length: LISTEN_ROUNDS }, () => {
    const scene = makeScene(level, rand);
    return { scene, steps: makeSteps(level, scene, rand) };
  });
}

type Phase = 'intro' | 'listen' | 'do' | 'feedback' | 'hint' | 'done';

const INTRO = {
  en: 'Listen carefully, then do what I say!',
  boy: 'اِسْمَعْ جَيِّدًا، ثُمَّ افْعَلْ مَا أَقُولُ.',
  girl: 'اِسْمَعِي جَيِّدًا، ثُمَّ افْعَلِي مَا أَقُولُ.',
};
const NICE_TRY = { en: 'Nice try! Here is what I asked.', ar: 'مُحَاوَلَةٌ جَمِيلَةٌ! هَذَا مَا طَلَبْتُ.' };
const LANG_NAME = { en: 'English', ar: 'العَرَبِيَّة' };

/** Simple original drawings of the things that can be coloured (white until coloured). */
function ObjectArt({ id, fill }: { id: SceneObjectId; fill: string }) {
  const line = { stroke: '#3d2c1e', strokeWidth: 5, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 100 100" width="84" height="84" aria-hidden="true">
      {id === 'ball' && (
        <g>
          <circle cx="50" cy="52" r="38" fill={fill} {...line} />
          <path d="M14 46 Q50 70 86 46" fill="none" {...line} />
        </g>
      )}
      {id === 'hat' && (
        <g>
          <path d="M28 70 L34 26 Q50 16 66 26 L72 70 Z" fill={fill} {...line} />
          <ellipse cx="50" cy="72" rx="42" ry="10" fill={fill} {...line} />
        </g>
      )}
      {id === 'star' && (
        <polygon points="50,8 61,38 93,38 67,57 77,90 50,70 23,90 33,57 7,38 39,38" fill={fill} {...line} />
      )}
      {id === 'cup' && (
        <g>
          <path d="M70 40 Q92 42 86 60 Q82 72 66 70" fill="none" {...line} />
          <path d="M18 26 L74 26 L66 86 L26 86 Z" fill={fill} {...line} />
        </g>
      )}
    </svg>
  );
}

function Pic({ o, fill, size }: { o: SceneObject; fill?: ColorId; size: number }) {
  if (o.kind === 'colorable') {
    return <span style={{ display: 'inline-block', width: `${size}px`, height: `${size}px` }}>
      <ObjectArt id={o.id} fill={fill ? colorById(fill).hex : '#ffffff'} />
    </span>;
  }
  return <span aria-hidden="true" style={{ fontSize: `${Math.round(size * 0.8)}px`, lineHeight: 1 }}>{o.emoji}</span>;
}

/** One asked step as pictures: 👆 thing · 🖌️ colour thing · thing ➡️ place. */
function StepCard({ s, k, lit, done, lang, text }: { s: Step; k: number; lit: boolean; done: boolean; lang: Lang; text: string }) {
  const o = objectById(s.target);
  return (
    <div data-step={k} data-lit={lit ? '' : undefined}
      style={{
        display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 16px', borderRadius: '22px',
        border: lit ? '6px solid #2a9d8f' : '4px solid #e0c9a6', background: lit ? '#d8f3dc' : '#fff', opacity: lit ? 1 : 0.5,
      }}>
      <span style={{ fontSize: '30px', fontWeight: 'bold', color: '#7f5539' }}>{k + 1}</span>
      {s.verb === 'tap' && <span aria-hidden="true" style={{ fontSize: '48px' }}>{'\u{1F446}'}</span>}
      {s.verb === 'color' && (
        <span aria-hidden="true" style={{ width: '44px', height: '44px', borderRadius: '50%', background: colorById(s.color!).hex, border: '4px solid #3d2c1e' }} />
      )}
      <Pic o={o} fill={s.verb === 'color' ? s.color : undefined} size={64} />
      {s.verb === 'move' && <span aria-hidden="true" style={{ fontSize: '40px' }}>{'\u{27A1}\u{FE0F}'}</span>}
      {s.verb === 'move' && <Pic o={objectById(s.to!)} size={64} />}
      {done && <span aria-label="done" style={{ fontSize: '40px', color: '#2a9d8f' }}>{'\u{2714}\u{FE0F}'}</span>}
      {lang === 'ar' ? <Ar text={text} size={26} /> : <span style={{ fontSize: '22px' }}>{text}</span>}
    </div>
  );
}

/**
 * Listen and do: a room of things and a spoken chain of steps ("First, colour the hat blue, then put
 * the cat on the chair, then tap the door."), said once (again on request up to level 3). Tap a
 * thing; tap a colour, then a thing to colour it; tap a thing, then a place to put it there. Right
 * only when every step is done in order; a wrong step gently shows each asked step and the game goes
 * on. Starts in the child's first language (the host's lang: English unless the parent put Arabic first);
 * the toggle button switches between English and Arabic. One result per instruction.
 */
export function ListenDo({ profileId, level, lang: startLang, onDone, rand = Math.random }: GameProps) {
  const { setup, failed, retry } = useArabicSetup(profileId, 'the listen and do game');
  const play = useVoice(setup?.rate ?? 0.9);
  const timers = useTimers();
  const cfg = listenDoConfig(level);
  const [rounds] = useState(() => makeRounds(level, rand));
  const [, setDraw] = useState(0);
  const redraw = () => setDraw((n) => n + 1);
  const g = useRef({
    phase: 'intro' as Phase, round: 0, pos: 0, correct: 0, shown: -1, lang: startLang as Lang,
    held: null as SceneObjectId | null, brush: null as ColorId | null,
    colors: {} as Partial<Record<SceneObjectId, ColorId>>, placed: {} as Partial<Record<SceneObjectId, SceneObjectId>>,
  });
  const finished = useRef(false);
  const started = useRef(false);
  const gender = setup?.gender;

  const fire = (seq: Utt[]) => {
    play(seq).catch((err) => console.error('A listen and do sound failed', err));
  };
  const setPhase = (p: Phase) => {
    g.current.phase = p;
    redraw();
  };
  const words = (r: number) => describeSteps(rounds[r].steps, rounds[r].scene, g.current.lang, gender);
  const instruction = (r: number): Utt[] => [{ text: words(r).spoken, lang: g.current.lang }];

  const startRound = (r: number) => {
    Object.assign(g.current, { round: r, pos: 0, shown: -1, held: null, brush: null, colors: {}, placed: {} });
    setPhase('listen');
    timers.after(play(instruction(r)), 4000 + 3500 * rounds[r].steps.length, () => setPhase('do'));
  };

  useEffect(() => {
    if (!setup || started.current) return;
    started.current = true;
    const intro: Utt = g.current.lang === 'ar'
      ? { text: gender === 'girl' ? INTRO.girl : INTRO.boy, lang: 'ar' }
      : { text: INTRO.en, lang: 'en' };
    timers.after(play([intro]), 6000, () => startRound(0));
  }, [setup]);

  if (failed) return <LoadError screen="memory-listendo" onRetry={retry} />;
  if (!setup) return <div data-loading />;

  const s = g.current;
  const rd = rounds[s.round];
  const lang = s.lang;

  const next = (p: Promise<void>, minMs: number) => {
    const n = s.round + 1;
    if (n < LISTEN_ROUNDS) {
      timers.after(p, 5000, () => startRound(n), minMs);
      return;
    }
    finished.current = true;
    finishAfter(p, onDone, { correct: s.correct, total: LISTEN_ROUNDS, itemResults: [] });
  };

  /** After a wrong step: "Nice try!", then each asked step lit and said in turn, then the next round. */
  const hint = () => {
    setPhase('hint');
    const { parts } = words(s.round);
    const sayStep = (k: number) => {
      if (k === parts.length) {
        next(Promise.resolve(), 600);
        return;
      }
      s.shown = k;
      redraw();
      timers.after(play([{ text: parts[k], lang }]), 6000, () => sayStep(k + 1), HINT_STEP_MS);
    };
    timers.after(play([{ text: NICE_TRY[lang], lang }]), 4000, () => sayStep(0), 600);
  };

  const act = (a: Step) => {
    if (!sameStep(a, rd.steps[s.pos])) {
      hint();
      return;
    }
    if (a.verb === 'color') s.colors = { ...s.colors, [a.target]: a.color };
    if (a.verb === 'move') s.placed = { ...s.placed, [a.target]: a.to };
    s.pos += 1;
    if (s.pos < rd.steps.length) {
      redraw();
      return;
    }
    s.correct += 1;
    setPhase('feedback');
    const yes = lang === 'ar' ? [praise(ARABIC_PHRASES_FROM, gender)[0]] : [WELL_DONE];
    next(play(yes), 900);
  };

  const tapObject = (o: SceneObject) => {
    if (finished.current || s.phase !== 'do') return;
    if (s.brush) {
      const c = s.brush;
      s.brush = null;
      if (o.kind === 'colorable') {
        act({ verb: 'color', target: o.id, color: c });
        return;
      }
    }
    if (s.held) {
      const h = s.held;
      s.held = null;
      if (h === o.id) {
        redraw(); // put it back down
        return;
      }
      if (o.kind === 'place') {
        act({ verb: 'move', target: h, to: o.id });
        return;
      }
    }
    // The asked step decides: only the thing to be moved lifts up (the next tap on a place puts it
    // there); every other tap is a judged tap, so wrong taps can't be swept through unjudged.
    const want = rd.steps[s.pos];
    if (want.verb === 'move' && want.target === o.id) {
      s.held = o.id;
      redraw();
      return;
    }
    act({ verb: 'tap', target: o.id });
  };

  const tapColor = (c: ColorId) => {
    if (finished.current || s.phase !== 'do') return;
    s.held = null;
    if (s.brush === c) {
      // Tapping the armed colour again puts the brush down.
      s.brush = null;
      redraw();
      return;
    }
    s.brush = c;
    redraw();
    const def = colorById(c);
    fire([lang === 'ar' ? { text: def.ar, lang: 'ar' } : { text: def.en, lang: 'en' }]);
  };

  const toggleLang = () => {
    if (finished.current || s.phase === 'listen' || s.phase === 'hint') return;
    s.lang = s.lang === 'en' ? 'ar' : 'en';
    redraw();
    fire([{ text: LANG_NAME[s.lang], lang: s.lang }]);
  };

  const ph = s.phase;
  const inRoom = ph !== 'intro';
  const canReplay = level <= REPLAY_MAX_LEVEL && (ph === 'do' || ph === 'listen');
  const cue = ph === 'listen' ? '\u{1F442}' : ph === 'do' ? '\u{1F446}' : ph === 'hint' ? '\u{1F4AD}' : '\u{1F642}';
  const parts = ph === 'hint' ? words(s.round).parts : [];
  const placedOn = (place: SceneObjectId) => rd.scene.objects.filter((x) => s.placed[x.id] === place);
  const toggleOff = ph === 'listen' || ph === 'hint';

  return (
    <div data-listendo data-phase={ph} data-round={s.round} data-lang={lang} data-steps={cfg.steps}
      style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
      <RoundDots n={s.round} total={LISTEN_ROUNDS} />
      <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
        {canReplay && <ReplayButton onClick={() => fire(instruction(s.round))} />}
        <span aria-hidden="true" style={{ fontSize: '64px' }}>{cue}</span>
        <button data-lang-toggle aria-label={lang === 'en' ? 'Play in Arabic' : 'Play in English'} onClick={toggleLang}
          style={{
            width: '96px', height: '96px', borderRadius: '50%', border: '5px solid #2a9d8f', background: '#fff', cursor: 'pointer',
            fontSize: '48px', lineHeight: 1, opacity: toggleOff ? 0.4 : 1,
          }}>
          {lang === 'en' ? <Ar text="ع" size={52} /> : '\u{1F1EC}\u{1F1E7}'}
        </button>
      </div>
      {inRoom && (
        <div data-room
          style={{
            maxWidth: '760px', display: 'flex', flexWrap: 'wrap', gap: '14px', justifyContent: 'center', padding: '16px',
            borderRadius: '28px', background: '#fff7e6', border: '6px solid #ffb703',
          }}>
          {rd.scene.objects.map((o) => {
            const gone = !!s.placed[o.id];
            const held = s.held === o.id;
            const fill = s.colors[o.id];
            const on = o.kind === 'place' ? placedOn(o.id) : [];
            return (
              <button key={o.id} data-obj={o.id} data-kind={o.kind} data-held={held ? '' : undefined} data-fill={fill}
                data-gone={gone ? '' : undefined} data-holding={on.map((x) => x.id).join(' ') || undefined}
                aria-label={o.en} disabled={gone} onClick={() => tapObject(o)}
                style={{
                  position: 'relative', width: '120px', height: '120px', borderRadius: '24px', cursor: 'pointer', padding: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', visibility: gone ? 'hidden' : 'visible',
                  border: held ? '6px solid #2a9d8f' : '4px solid #f1d9b5', background: held ? '#d8f3dc' : '#fff',
                  transform: held ? 'translateY(-10px) scale(1.08)' : 'none', transition: 'transform 120ms',
                }}>
                <Pic o={o} fill={fill} size={84} />
                {on.length > 0 && (
                  <span style={{ position: 'absolute', top: '2px', right: '2px', display: 'flex', gap: '2px' }}>
                    {on.map((x) => <Pic key={x.id} o={x} fill={s.colors[x.id]} size={44} />)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
      {inRoom && (
        <div data-palette style={{ display: 'flex', gap: '18px', justifyContent: 'center' }}>
          {COLORS.map((c) => (
            <button key={c.id} data-color={c.id} data-armed={s.brush === c.id ? '' : undefined} aria-label={c.en}
              onClick={() => tapColor(c.id)}
              style={{
                width: '84px', height: '84px', borderRadius: '50%', background: c.hex, cursor: 'pointer',
                border: s.brush === c.id ? '8px solid #3d2c1e' : '5px solid #fff', boxShadow: '0 2px 6px rgba(0,0,0,0.25)',
                transform: s.brush === c.id ? 'scale(1.12)' : 'none',
              }}>
              {s.brush === c.id && <span aria-hidden="true" style={{ fontSize: '36px' }}>{'\u{1F58C}\u{FE0F}'}</span>}
            </button>
          ))}
        </div>
      )}
      {ph === 'hint' && (
        <div data-hint style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
          {rd.steps.map((st, k) => (
            <StepCard key={k} s={st} k={k} lit={k <= s.shown} done={k < s.pos} lang={lang} text={parts[k]} />
          ))}
        </div>
      )}
    </div>
  );
}
