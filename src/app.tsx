import { signal } from '@preact/signals';

export type Screen =
  | { name: 'who' }
  | { name: 'island'; profileId: string }
  | { name: 'area'; profileId: string }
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
  return <div data-screen={s.name}>{s.name}</div>;
}
