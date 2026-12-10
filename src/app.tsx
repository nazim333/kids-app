import { signal } from '@preact/signals';
import type { AreaId } from './data/types';
import { ActivityHost } from './screens/ActivityHost';
import { AreaPicker } from './screens/AreaPicker';
import { Island } from './screens/Island';
import { ProfileEdit } from './screens/ProfileEdit';
import { TodaysPlan } from './screens/TodaysPlan';
import { WhoIsPlaying } from './screens/WhoIsPlaying';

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

export function App() {
  const s = screen.value;
  if (s.name === 'who') return <WhoIsPlaying />;
  if (s.name === 'profileEdit') return <ProfileEdit />;
  if (s.name === 'island') return <Island key={s.profileId} profileId={s.profileId} />;
  if (s.name === 'area') return <AreaPicker key={`${s.profileId}-${s.areaId}`} profileId={s.profileId} areaId={s.areaId} />;
  if (s.name === 'plan') return <TodaysPlan key={s.profileId} profileId={s.profileId} />;
  if (s.name === 'activity') {
    return <ActivityHost key={`${s.profileId}-${s.activityId}`} profileId={s.profileId} activityId={s.activityId} />;
  }
  return <div data-screen={s.name}>{s.name}</div>;
}
