import { useEffect, useRef, useState } from 'preact/hooks';
import { go } from '../app';
import { registry, type ActivityDef, type ActivityResult } from '../activities/types';
import { MoveBreak } from '../activities/MoveBreak';
import { speak } from '../audio/speech';
import { get } from '../data/db';
import type { Lang } from '../data/types';
import { today } from '../logic/dates';
import { limit, loadLimitState } from '../logic/timeLimit';
import {
  choosePiece, completeActivity, currentLevel, needsMoveBreak, noteActivityDone, warmUpGroups, warmUpItems,
} from '../logic/session';
import { Celebrate } from '../ui/Celebrate';
import { LoadError } from '../ui/LoadError';

interface WarmUp { def: ActivityDef; level: number; itemIds: string[] }

type Phase =
  | { k: 'loading' }
  | { k: 'error' }
  | { k: 'warmup'; index: number }
  | { k: 'play' }
  | { k: 'saving' }
  | { k: 'celebrate'; choices: string[]; stickers: string[]; bonus: boolean; busy: boolean }
  | { k: 'move' };

/**
 * Runs one activity: a short warm-up review of due items first (if any), then the chosen
 * activity, then the celebration where the child picks a piece, and every 4th time a move break.
 */
export function ActivityHost({ profileId, activityId }: { profileId: string; activityId: string }) {
  const def = registry[activityId] as ActivityDef | undefined;
  const [phase, setPhase] = useState<Phase>({ k: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const setup = useRef<{ rate: number; level: number; lang: Lang; warmUps: WarmUp[] }>({ rate: 0.9, level: 1, lang: 'en', warmUps: [] });
  const warmResults = useRef<ActivityResult['itemResults']>([]);
  const startedAt = useRef(0);
  /** This app session's activity count for the child, noted when the activity was saved. */
  const sessionCount = useRef(0);
  /**
   * The one step that may still report a result ('warm-0', 'play', 'celebrate'), cleared on the first report.
   * A ref, not state, so a double tap calling onDone twice in the same tick is ignored the second time.
   */
  const step = useRef<string | null>(null);
  const claim = (name: string) => {
    if (step.current !== name) return false;
    step.current = null;
    return true;
  };

  const startWarmUp = (index: number) => {
    step.current = `warm-${index}`;
    setPhase({ k: 'warmup', index });
  };
  const startPlay = () => {
    startedAt.current = Date.now();
    step.current = 'play';
    setPhase({ k: 'play' });
  };

  useEffect(() => {
    let alive = true;
    if (!def) {
      console.error(`Unknown activity "${activityId}"`);
      setPhase({ k: 'error' });
      return;
    }
    setPhase({ k: 'loading' });
    step.current = null;
    warmResults.current = [];
    (async () => {
      // Already out of time: no new activity starts.
      const st = await loadLimitState(profileId).catch((err) => {
        console.error('Could not check play time', err);
        return 'ok' as const;
      });
      if (st === 'over') return null;
      const [settings, level, due, profile] = await Promise.all([
        get('settings', profileId), currentLevel(profileId, def), warmUpItems(profileId, today()), get('profiles', profileId),
      ]);
      const warmUps = await Promise.all(
        warmUpGroups(due).map(async (g) => {
          const d = registry[g.activityId];
          return { def: d, level: await currentLevel(profileId, d), itemIds: g.itemIds };
        }),
      );
      // The child's first language (which language's learning comes first) is the starting language of
      // activities marked followsFirstLang (Listen and do); every other activity gets 'en'.
      return { rate: settings?.voiceRate ?? 0.9, level, lang: profile?.firstLang ?? ('en' as Lang), warmUps };
    })()
      .then((s) => {
        if (!alive) return;
        if (!s) {
          go({ name: 'tomorrow', profileId });
          return;
        }
        setup.current = s;
        if (s.warmUps.length > 0) {
          void speak("Let's warm up!", 'en', { rate: s.rate });
          startWarmUp(0);
        } else startPlay();
      })
      .catch((err) => {
        console.error('Could not start the activity', err);
        if (alive) setPhase({ k: 'error' });
      });
    return () => { alive = false; };
  }, [profileId, activityId, attempt]);

  const onWarmUpDone = (index: number, r: ActivityResult) => {
    if (!claim(`warm-${index}`)) return;
    warmResults.current = [...warmResults.current, ...r.itemResults];
    if (index + 1 < setup.current.warmUps.length) startWarmUp(index + 1);
    else startPlay();
  };

  const onPlayDone = (r: ActivityResult) => {
    if (!def || !claim('play')) return;
    setPhase({ k: 'saving' });
    // Warm-up answers are saved with this activity (one transaction); they do not change its score.
    const merged = { ...r, itemResults: [...warmResults.current, ...r.itemResults] };
    completeActivity(profileId, def, merged, startedAt.current, Date.now())
      .then((out) => {
        sessionCount.current = noteActivityDone(profileId);
        step.current = 'celebrate';
        setPhase({ k: 'celebrate', choices: out.newPieceChoices, stickers: out.stickers, bonus: out.planBonus, busy: false });
      })
      .catch((err) => {
        console.error('Could not save the activity', err);
        setPhase({ k: 'error' });
      });
  };

  const afterReward = () => {
    if (needsMoveBreak(sessionCount.current)) setPhase({ k: 'move' });
    else leave();
  };

  const onPick = (pieceId: string | null) => {
    if (phase.k !== 'celebrate' || !claim('celebrate')) return;
    setPhase({ ...phase, busy: true });
    (pieceId ? choosePiece(profileId, pieceId) : Promise.resolve())
      .then(afterReward)
      .catch((err) => {
        console.error('Could not keep the chosen piece', err);
        setPhase({ k: 'error' });
      });
  };

  /** Where a finished activity leads: the island, or goodbye if the time ran out meanwhile. */
  const leave = () => {
    const l = limit.peek();
    go(l?.profileId === profileId && l.state === 'over' ? { name: 'tomorrow', profileId } : { name: 'island', profileId });
  };
  const home = leave;

  if (phase.k === 'error') {
    return <LoadError screen="activity" onRetry={def ? () => setAttempt((n) => n + 1) : undefined} />;
  }

  const quit = (
    <button data-quit aria-label="Back to my island" onClick={home}
      style={{ position: 'fixed', top: '16px', left: '16px', width: '76px', height: '76px', borderRadius: '50%', border: '4px solid #fff', background: '#ffb703', fontSize: '40px', zIndex: 5 }}>
      {'\u{1F3DD}️'}
    </button>
  );

  const langFor = (d: ActivityDef): Lang => (d.followsFirstLang ? setup.current.lang : 'en');

  let body = null;
  if (phase.k === 'warmup') {
    const w = setup.current.warmUps[phase.index];
    const C = w.def.component;
    body = (
      <div data-warmup>
        <div aria-hidden="true" style={{ textAlign: 'center', fontSize: '64px' }}>{'☀️'}</div>
        <C key={`warm-${phase.index}`} profileId={profileId} level={w.level} lang={langFor(w.def)} reviewItemIds={w.itemIds}
          onDone={(r) => onWarmUpDone(phase.index, r)} />
      </div>
    );
  } else if (phase.k === 'play' && def) {
    const C = def.component;
    body = <C key="play" profileId={profileId} level={setup.current.level} lang={langFor(def)} onDone={onPlayDone} />;
  } else if (phase.k === 'celebrate') {
    body = (
      <Celebrate choices={phase.choices} stickers={phase.stickers} planBonus={phase.bonus}
        rate={setup.current.rate} busy={phase.busy} onPick={onPick} />
    );
  } else if (phase.k === 'move') {
    body = <MoveBreak rate={setup.current.rate} onDone={home} />;
  }

  return (
    <div data-screen="activity" style={{ minHeight: '100vh', padding: '100px 24px 24px' }}>
      {(phase.k === 'warmup' || phase.k === 'play' || phase.k === 'move') && quit}
      {body}
    </div>
  );
}
