import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import type { AreaId } from './data/types';
import { ActivityHost } from './screens/ActivityHost';
import { AreaPicker } from './screens/AreaPicker';
import { Island } from './screens/Island';
import { ProfileEdit } from './screens/ProfileEdit';
import { SeeYouTomorrow } from './screens/SeeYouTomorrow';
import { TodaysPlan } from './screens/TodaysPlan';
import { WhoIsPlaying } from './screens/WhoIsPlaying';
import { limit, startUsageClock } from './logic/timeLimit';
import { Timer } from './ui/Timer';

export type Screen =
  | { name: 'who' }
  | { name: 'island'; profileId: string }
  | { name: 'area'; profileId: string; areaId: AreaId }
  | { name: 'activity'; profileId: string; activityId: string }
  | { name: 'plan'; profileId: string }
  | { name: 'tomorrow'; profileId: string }
  | { name: 'parent' }
  | { name: 'profileEdit'; profileId?: string };

export const screen = signal<Screen>({ name: 'who' });

export function go(s: Screen): void {
  screen.value = s;
}

/** The child whose play time runs on this screen (not while choosing who plays, in the parent area, or at goodbye). */
function clockProfile(s: Screen): string | null {
  if (s.name === 'who' || s.name === 'parent' || s.name === 'profileEdit' || s.name === 'tomorrow') return null;
  return s.profileId;
}

export function App() {
  const s = screen.value;
  const clockId = clockProfile(s);
  useEffect(() => {
    if (!clockId) {
      limit.value = null;
      return;
    }
    return startUsageClock(clockId);
  }, [clockId]);

  const lim = limit.value;
  const over = !!clockId && lim?.profileId === clockId && lim.state === 'over';
  const idle = s.name === 'island' || s.name === 'area' || s.name === 'plan';
  useEffect(() => {
    if (over && idle && clockId) go({ name: 'tomorrow', profileId: clockId });
  }, [over, idle, clockId]);

  const warn = !!clockId && lim?.profileId === clockId && lim.state === 'warning';
  return (
    <>
      {warn && <Timer />}
      <Screens s={s} />
    </>
  );
}

function Screens({ s }: { s: Screen }) {
  if (s.name === 'who') return <WhoIsPlaying />;
  if (s.name === 'profileEdit') return <ProfileEdit />;
  if (s.name === 'tomorrow') return <SeeYouTomorrow profileId={s.profileId} />;
  if (s.name === 'island') return <Island key={s.profileId} profileId={s.profileId} />;
  if (s.name === 'area') return <AreaPicker key={`${s.profileId}-${s.areaId}`} profileId={s.profileId} areaId={s.areaId} />;
  if (s.name === 'plan') return <TodaysPlan key={s.profileId} profileId={s.profileId} />;
  if (s.name === 'activity') {
    return <ActivityHost key={`${s.profileId}-${s.activityId}`} profileId={s.profileId} activityId={s.activityId} />;
  }
  return <div data-screen={s.name}>{s.name}</div>;
}
