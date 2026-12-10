import { useEffect, useState } from 'preact/hooks';
import { Tracing } from '../activities/Tracing';
import { ARABIC_LETTERS } from '../content/arabicLetters';
import { ARABIC_STROKES } from '../content/strokes/arabic';
import { DIGIT_STROKES } from '../content/strokes/digits';
import { LATIN_STROKES } from '../content/strokes/latin';
import type { Script, StrokeGlyph } from '../content/strokes/types';
import { GlyphArt } from '../ui/GlyphArt';

/**
 * Dev-only page (`/#/dev/strokes?set=arabic|latin|digits&cols=6&grid=1&only=ba,ta`): every glyph in its
 * font with the tracing guide on top, to check the hand-authored stroke data by eye. Not in the
 * production build (main.tsx only imports it when `import.meta.env.DEV`).
 */
const SETS: Record<Script, { ids: string[]; data: StrokeGlyph[] }> = {
  arabic: { ids: ARABIC_LETTERS.map((l) => l.id), data: ARABIC_STROKES },
  latin: { ids: [...'abcdefghijklmnopqrstuvwxyz', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'], data: LATIN_STROKES },
  digits: { ids: [...'0123456789'], data: DIGIT_STROKES },
};
const COLOURS = ['#e63946', '#1d4ed8', '#9333ea', '#ea580c', '#0f766e'];

function params(): URLSearchParams {
  const q = location.hash.indexOf('?');
  return new URLSearchParams(q >= 0 ? location.hash.slice(q + 1) : '');
}

function Cell({ script, id, glyph, grid, size }: { script: Script; id: string; glyph?: StrokeGlyph; grid: boolean; size: number }) {
  const ticks = Array.from({ length: 11 }, (_, i) => i * 10);
  return (
    <figure data-cell={id} style={{ margin: 0, border: '1px solid #999', background: '#fff' }}>
      <svg viewBox="-6 -6 112 112" width={size} height={size}>
        <defs>
          {COLOURS.map((c, i) => (
            <marker key={c} id={`arrow-${i}`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={c} />
            </marker>
          ))}
        </defs>
        <rect x={0} y={0} width={100} height={100} fill="none" stroke="#bbb" stroke-width={0.4} />
        {grid && ticks.map((t) => (
          <g key={t}>
            <line x1={t} y1={0} x2={t} y2={100} stroke={t === 50 ? '#9ad' : '#e3e3e3'} stroke-width={0.3} />
            <line x1={0} y1={t} x2={100} y2={t} stroke={t === 50 ? '#9ad' : '#e3e3e3'} stroke-width={0.3} />
            <text x={t} y={-1.5} font-size={3} text-anchor="middle" fill="#888">{t}</text>
            <text x={-1.5} y={t + 1} font-size={3} text-anchor="end" fill="#888">{t}</text>
          </g>
        ))}
        <GlyphArt script={script} id={id} fill="#c9c9c9" />
        {glyph?.strokes.map((s, i) => {
          const c = COLOURS[i % COLOURS.length];
          return (
            <g key={i}>
              <polyline points={s.points.map((p) => p.join(',')).join(' ')} fill="none" stroke={c} stroke-width={1.2}
                stroke-linejoin="round" stroke-linecap="round" marker-end={`url(#arrow-${i % COLOURS.length})`} opacity={0.85} />
              {s.points.map((p, j) => <circle key={j} cx={p[0]} cy={p[1]} r={0.7} fill={c} />)}
              <circle cx={s.points[0][0]} cy={s.points[0][1]} r={2.6} fill="#2a9d8f" opacity={0.8} />
              <text x={s.points[0][0]} y={s.points[0][1] + 1.2} font-size={3.4} text-anchor="middle" fill="#fff">{i + 1}</text>
            </g>
          );
        })}
        {glyph?.dots?.map((d, i) => <circle key={`d${i}`} cx={d[0]} cy={d[1]} r={2.4} fill="none" stroke="#f59e0b" stroke-width={1} />)}
      </svg>
      <figcaption style={{ textAlign: 'center', font: '14px monospace' }}>{id}{glyph ? '' : ' (no data)'}</figcaption>
    </figure>
  );
}

export function DevStrokes() {
  const p = params();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    document.fonts.ready.then(() => setReady(true), (err) => console.error('Fonts did not load', err));
  }, []);
  const trace = p.get('trace') as Script | null;
  if (trace) {
    // `?trace=arabic&level=1`: the tracing game itself, for a throwaway profile.
    return (
      <div data-dev-strokes data-ready={ready ? '1' : undefined} style={{ padding: '100px 24px 24px' }}>
        <Tracing script={trace} profileId="dev-strokes" level={Number(p.get('level') ?? 1)} lang="en"
          onDone={(r) => console.info('Tracing done', r)} />
      </div>
    );
  }
  const script = (p.get('set') ?? 'arabic') as Script;
  const set = SETS[script] ?? SETS.arabic;
  const only = p.get('only')?.split(',');
  const ids = only ? set.ids.filter((id) => only.includes(id)) : set.ids;
  const cols = Number(p.get('cols') ?? 6);
  const size = Number(p.get('size') ?? 220);
  const grid = p.get('grid') !== '0';
  return (
    <div data-dev-strokes data-ready={ready ? '1' : undefined} style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, ${size + 2}px)`, gap: '6px', padding: '6px' }}>
      {ids.map((id) => <Cell key={id} script={script} id={id} glyph={set.data.find((g) => g.id === id)} grid={grid} size={size} />)}
    </div>
  );
}
