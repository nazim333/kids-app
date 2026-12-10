import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
// Bundled fonts (SIL OFL 1.1, see content/credits.ts): Arabic text, and Latin letters/digits for tracing.
// Only the regular weights are used.
import '@fontsource/noto-naskh-arabic/arabic-400.css';
import '@fontsource/andika/latin-400.css';
import './activities';
import { App } from './app';
import { notifyOfflineReady } from './logic/offlineReady';
import './styles.css';

const root = document.getElementById('app')!;

if (import.meta.env.DEV && location.hash.startsWith('#/dev/strokes')) {
  // Dev-only page to check tracing stroke data over the glyphs; dropped from production builds.
  import('./dev/DevStrokes').then(
    ({ DevStrokes }) => render(<DevStrokes />, root),
    (err) => console.error('Could not open the strokes dev page', err),
  );
} else if (import.meta.env.DEV && location.hash.startsWith('#/dev/clips')) {
  // Dev-only page to listen to every bundled clip and tick the bad ones; dropped from production builds.
  import('./dev/DevClips').then(
    ({ DevClips }) => render(<DevClips />, root),
    (err) => console.error('Could not open the clips dev page', err),
  );
} else {
  registerSW({ immediate: true, onOfflineReady: notifyOfflineReady });
  render(<App />, root);
}
