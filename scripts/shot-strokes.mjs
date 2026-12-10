// Screenshots the dev page /#/dev/strokes in WebKit, to check the tracing stroke data by eye.
// Needs the dev server running (npx vite --port 5179). Usage:
//   node scripts/shot-strokes.mjs <outDir> [baseUrl] [set=arabic|latin|digits ...] [--query "cols=4&size=300"]
import { webkit } from '@playwright/test';

const args = process.argv.slice(2);
const outDir = args[0];
if (!outDir) throw new Error('Usage: node scripts/shot-strokes.mjs <outDir> [baseUrl] [sets...] [--query q]');
const qi = args.indexOf('--query');
const extra = qi >= 0 ? `&${args[qi + 1]}` : '';
const rest = (qi >= 0 ? args.slice(1, qi).concat(args.slice(qi + 2)) : args.slice(1));
const base = rest.find((a) => a.startsWith('http')) ?? 'http://localhost:5179';
const sets = rest.filter((a) => !a.startsWith('http'));

const browser = await webkit.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('page:', m.text()); });
  for (const set of sets.length ? sets : ['arabic', 'latin', 'digits']) {
    await page.goto(`${base}/#/dev/strokes?set=${set}${extra}`);
    await page.reload(); // the hash route is read at start-up
    await page.waitForSelector('[data-dev-strokes][data-ready]');
    const file = `${outDir}/${set}${extra.replace(/[^a-z0-9]+/gi, '-')}.png`;
    await page.locator('[data-dev-strokes]').screenshot({ path: file });
    console.log('saved', file);
  }
} finally {
  await browser.close();
}
