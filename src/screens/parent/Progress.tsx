import { useEffect, useState } from 'preact/hooks';
import { registry } from '../../activities/types';
import { AREAS } from '../../content/areas';
import { ARABIC_LETTERS } from '../../content/arabicLetters';
import { all } from '../../data/db';
import { AREA_IDS, type AreaId } from '../../data/types';
import { addDays, today } from '../../logic/dates';
import { btn, Message, Section } from './parentUi';

const KNOWN_BOX = 2;
const HARD_WRONG = 2;
const WEAK_RATIO = 0.6;

export interface ProgressData {
  days: { date: string; minutes: number }[];
  areas: Record<AreaId, { week: number; total: number }>;
  skills: { skillId: string; level: number; weekAccuracy: number | null }[];
  lettersKnown: string[];
  lettersHard: string[];
  longestSequence: number | null;
  reviewsRemembered: number;
  reviewsTotal: number;
  plansCompleted: number;
  plansMade: number;
}

const letter = (id: string) => ARABIC_LETTERS.find((l) => l.id === id);
const letterLabel = (id: string) => {
  const l = letter(id);
  return l ? `${l.glyph} ${l.name}` : id;
};

/** Everything the progress page shows for one child, from what is stored. `now` is for tests. */
export async function loadProgress(profileId: string, now = new Date()): Promise<ProgressData> {
  const mine = <T extends { profileId: string }>(rows: T[]) => rows.filter((r) => r.profileId === profileId);
  const [usage, logs, skills, reviews, plans] = await Promise.all([
    all('usage').then(mine), all('logs').then(mine), all('skills').then(mine), all('reviews').then(mine), all('plans').then(mine),
  ]);
  const end = today(now);
  const weekStart = addDays(end, -6);
  const inWeek = (date: string) => date >= weekStart && date <= end;

  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(end, i - 6);
    const sec = usage.find((u) => u.date === date)?.secondsUsed ?? 0;
    return { date, minutes: Math.round(sec / 60) };
  });

  const weekLogs = logs.filter((l) => inWeek(today(new Date(l.startedAt))));
  const areas = Object.fromEntries(AREA_IDS.map((a) => [a, {
    week: weekLogs.filter((l) => l.area === a).length,
    total: logs.filter((l) => l.area === a).length,
  }])) as ProgressData['areas'];

  // A placement's skill only records that it ran (its score is what the child already knew, not a weakness).
  const placementSkills = new Set(Object.values(registry).filter((d) => d.placement).map((d) => d.skillId));
  const skillRows = skills.filter((s) => !placementSkills.has(s.skillId)).map((s) => {
    const recent = weekLogs.filter((l) => l.skillId === s.skillId);
    const total = recent.reduce((n, l) => n + l.total, 0);
    const correct = recent.reduce((n, l) => n + l.correct, 0);
    return { skillId: s.skillId, level: s.level, weekAccuracy: total > 0 ? correct / total : null };
  }).sort((a, b) => a.skillId.localeCompare(b.skillId));

  const letterIds = (ids: string[]) => ARABIC_LETTERS.map((l) => l.id).filter((id) => ids.includes(id));
  const lettersKnown = letterIds(reviews.filter((r) => r.itemId.startsWith('ar:') && r.box >= KNOWN_BOX).map((r) => r.itemId.slice(3)));
  const wrongCounts = new Map<string, number>();
  for (const l of weekLogs) {
    for (const id of l.wrongItemIds ?? []) {
      if (id.startsWith('ar:')) wrongCounts.set(id.slice(3), (wrongCounts.get(id.slice(3)) ?? 0) + 1);
    }
  }
  const lettersHard = letterIds([...wrongCounts].filter(([, n]) => n >= HARD_WRONG).map(([id]) => id));

  const seqLevels = [
    ...skills.filter((s) => s.skillId === 'memory.sequence').map((s) => s.level),
    ...logs.filter((l) => l.skillId === 'memory.sequence').map((l) => l.level),
  ];

  return {
    days,
    areas,
    skills: skillRows,
    lettersKnown,
    lettersHard,
    longestSequence: seqLevels.length ? Math.max(...seqLevels) + 1 : null,
    reviewsRemembered: reviews.filter((r) => r.box >= KNOWN_BOX).length,
    reviewsTotal: reviews.length,
    plansCompleted: plans.filter((p) => p.bonusGiven).length,
    plansMade: plans.length,
  };
}

export function Progress({ profileId }: { profileId: string }) {
  const [data, setData] = useState<ProgressData | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setError('');
    loadProgress(profileId)
      .then((d) => alive && setData(d))
      .catch((err) => {
        console.error('Could not load progress', err);
        if (alive) setError('Could not load the progress.');
      });
    return () => { alive = false; };
  }, [profileId, attempt]);

  if (error) {
    return (
      <div data-progress>
        <Message attr="data-progress-error" text={error} error />
        <button data-retry onClick={() => setAttempt((n) => n + 1)} style={btn}>Try again</button>
      </div>
    );
  }
  if (!data) return <p data-progress>Loading…</p>;

  const weekMinutes = data.days.reduce((n, d) => n + d.minutes, 0);
  const weak = data.skills.filter((s) => s.weekAccuracy !== null && s.weekAccuracy < WEAK_RATIO);
  const notYet = <em>not played yet</em>;

  return (
    <div data-progress>
      <Section title="Needs some help">
        {data.lettersHard.length === 0 && weak.length === 0 ? (
          <p>Nothing stands out this week.</p>
        ) : (
          <ul data-struggles>
            {data.lettersHard.length > 0 && <li>Arabic letters that were hard: {data.lettersHard.map(letterLabel).join(', ')}</li>}
            {weak.map((s) => (
              <li key={s.skillId}>{s.skillId}: {Math.round(s.weekAccuracy! * 100)}% right this week</li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Play time">
        <p data-minutes-today>Today: {data.days[6].minutes} min</p>
        <p data-minutes-week>Last 7 days: {weekMinutes} min</p>
        <ul style={{ listStyle: 'none', padding: 0, display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          {data.days.map((d) => <li key={d.date}>{d.date.slice(5)}: {d.minutes} min</li>)}
        </ul>
      </Section>

      <Section title="Arabic letters">
        <p data-letters-known>
          Known ({data.lettersKnown.length} of {ARABIC_LETTERS.length}): {data.lettersKnown.length ? data.lettersKnown.map(letterLabel).join(', ') : notYet}
        </p>
        <p data-letters-hard>
          Hard this week (wrong {HARD_WRONG}+ times): {data.lettersHard.length ? data.lettersHard.map(letterLabel).join(', ') : 'none'}
        </p>
      </Section>

      <Section title="Memory and review">
        <p data-memory-sequence>
          Longest sequence remembered: {data.longestSequence === null ? notYet : `${data.longestSequence} cards`}
        </p>
        <p data-reviews>Review items remembered: {data.reviewsRemembered} of {data.reviewsTotal}</p>
        <p data-plans>Today’s plans completed: {data.plansCompleted} of {data.plansMade}</p>
      </Section>

      <Section title="Activities per area">
        <table style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead><tr><th align="left">Area</th><th align="right">This week</th><th align="right">All time</th></tr></thead>
          <tbody>
            {AREA_IDS.map((a) => (
              <tr key={a} data-area-count={a}>
                <td>{AREAS[a].name}</td><td align="right">{data.areas[a].week}</td><td align="right">{data.areas[a].total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Levels">
        {data.skills.length === 0 ? <p data-skills>{notYet}</p> : (
          <ul data-skills>
            {data.skills.map((s) => <li key={s.skillId}>{s.skillId}: level {s.level}</li>)}
          </ul>
        )}
      </Section>
    </div>
  );
}
