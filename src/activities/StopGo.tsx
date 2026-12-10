import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { LoadError } from '../ui/LoadError';
import { ReplayButton, useArabicSetup, useVoice } from './arabicKit';
import { stopGoConfig } from './levels';
import { en, finishAfter, type GameProps, useTimers, WELL_DONE } from './memoryKit';

/** Part of each turn the animal is on screen; the rest is an empty pause. */
const SHOW_PART = 0.75;

type Kind = 'go' | 'stop';
interface Trial { n: number; kind: Kind; tap: null | 'hit' | 'oops' }
type Phase = 'ready' | 'play' | 'done';

const INTRO = [en("Tap the cat when it is awake! Don't tap the sleeping cat.")];

/** Awake and sleeping differ in face, colour and shape: a sunny yellow circle vs a dark blue pillow. */
function animalStyle(kind: Kind, size: number): JSX.CSSProperties {
  return {
    width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.55)}px`, lineHeight: 1,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', position: 'relative', cursor: 'pointer',
    borderRadius: kind === 'go' ? '50%' : '28px',
    background: kind === 'go' ? '#ffd60a' : '#1d3557',
    border: kind === 'go' ? '8px solid #ff9f1c' : '8px solid #457b9d',
  };
}

function AnimalFace({ kind }: { kind: Kind }) {
  return kind === 'go'
    ? <span aria-hidden="true">{'\u{1F63A}'}</span>
    : (
      <span aria-hidden="true">
        {'\u{1F634}'}
        <span style={{ position: 'absolute', top: '4px', right: '10px', fontSize: '0.45em' }}>{'\u{1F4A4}'}</span>
      </span>
    );
}

/**
 * Stop and go: animals come one by one. Tap the awake cat; hold back on the sleeping one. Each
 * animal is one result: a tap on an awake one, or no tap on a sleeping one, is right.
 */
export function StopGo({ profileId, level, onDone, rand = Math.random }: GameProps) {
  const { setup, failed, retry } = useArabicSetup(profileId, 'the stop and go game');
  const play = useVoice(setup?.rate ?? 0.9);
  const timers = useTimers();
  const cfg = stopGoConfig(level);
  const [kinds] = useState<Kind[]>(() => {
    const n = Math.floor((cfg.durationSec * 1000) / cfg.speedMs);
    return Array.from({ length: n }, () => (rand() < cfg.goRatio ? 'go' : 'stop'));
  });
  const [, setDraw] = useState(0);
  const redraw = () => setDraw((n) => n + 1);
  const g = useRef({ phase: 'ready' as Phase, trial: null as Trial | null, done: 0, correct: 0 });
  const finished = useRef(false);
  const spoke = useRef(false);

  useEffect(() => {
    if (!setup || spoke.current) return;
    spoke.current = true;
    void play(INTRO);
  }, [setup]);

  if (failed) return <LoadError screen="memory-stopgo" onRetry={retry} />;
  if (!setup) return <div data-loading />;

  const s = g.current;
  const onMs = Math.round(cfg.speedMs * SHOW_PART);
  const offMs = cfg.speedMs - onMs;

  const finish = () => {
    finished.current = true;
    s.phase = 'done';
    redraw();
    finishAfter(play([en('Great focus!'), WELL_DONE]), onDone, { correct: s.correct, total: kinds.length, itemResults: [] });
  };

  const endTrial = () => {
    const t = s.trial;
    if (!t) return;
    if ((t.kind === 'go' && t.tap === 'hit') || (t.kind === 'stop' && t.tap === null)) s.correct += 1;
    s.done = t.n + 1;
    s.trial = null;
    redraw();
    timers.later(() => runTrial(t.n + 1), offMs);
  };

  const runTrial = (n: number) => {
    if (n >= kinds.length) {
      finish();
      return;
    }
    s.trial = { n, kind: kinds[n], tap: null };
    redraw();
    timers.later(endTrial, onMs);
  };

  const start = () => {
    if (s.phase !== 'ready') return;
    s.phase = 'play';
    redraw();
    timers.later(() => runTrial(0), 600);
  };

  const tap = () => {
    const t = s.trial;
    if (finished.current || !t || t.tap) return;
    t.tap = t.kind === 'go' ? 'hit' : 'oops';
    if (t.tap === 'oops') void play([en('Shh! That one is sleeping.')]);
    redraw();
  };

  if (s.phase === 'ready') {
    return (
      <div data-stopgo data-phase="ready" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '24px' }}>
        <ReplayButton onClick={() => void play(INTRO)} />
        <div style={{ display: 'flex', gap: '48px', justifyContent: 'center' }}>
          {(['go', 'stop'] as Kind[]).map((k) => (
            <div key={k} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
              <div data-demo={k} style={{ ...animalStyle(k, 170), cursor: 'default' }}><AnimalFace kind={k} /></div>
              <div style={{ fontSize: '30px', fontWeight: 'bold', color: k === 'go' ? '#2a9d8f' : '#7f5539' }}>
                {k === 'go' ? '\u{1F446} Tap!' : '✋ Don’t tap!'}
              </div>
            </div>
          ))}
        </div>
        <button data-start aria-label="Start" onClick={start}
          style={{ width: '130px', height: '130px', borderRadius: '50%', border: '6px solid #fff', background: '#2a9d8f', fontSize: '64px', cursor: 'pointer' }}>
          {'▶️'}
        </button>
      </div>
    );
  }

  const t = s.trial;
  return (
    <div data-stopgo data-phase={s.phase} style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '24px' }}>
      <div data-time aria-hidden="true" style={{ width: '600px', maxWidth: '90vw', height: '26px', borderRadius: '13px', background: '#e9ecef', overflow: 'hidden', border: '3px solid #7f5539' }}>
        <div style={{ width: `${(100 * (kinds.length - s.done)) / kinds.length}%`, height: '100%', background: '#ffb703' }} />
      </div>
      <div style={{ height: '300px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {t && (
          <button key={t.n} data-animal={t.kind} data-trial={t.n} aria-label={t.kind === 'go' ? 'awake cat' : 'sleeping cat'}
            onClick={tap}
            style={{ ...animalStyle(t.kind, 240), boxShadow: t.tap === 'hit' ? '0 0 0 14px #2a9d8f' : 'none' }}>
            <AnimalFace kind={t.kind} />
            {t.tap === 'hit' && <span aria-hidden="true" style={{ position: 'absolute', top: '-20px', left: '-10px', fontSize: '64px' }}>{'⭐'}</span>}
            {t.tap === 'oops' && <span aria-hidden="true" style={{ position: 'absolute', top: '-20px', left: '-10px', fontSize: '64px' }}>{'\u{1F92B}'}</span>}
          </button>
        )}
      </div>
    </div>
  );
}
