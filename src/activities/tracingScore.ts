/**
 * Pure scoring of finger tracing. Everything is in the 0..100 drawing box (y grows downwards).
 */

export type Pt = [number, number];

export interface StrokeScore {
  /** Share of guide samples (every 2 units) within the tolerance of the drawn path. */
  coverage: number;
  /** Share of drawn samples (every 2 units) within the tolerance of the guide. */
  onPath: number;
  /** The drawn stroke starts nearer the guide's start than its end. */
  rightDirection: boolean;
}

export interface LevelRule { tolerance: number; coverage: number; onPath: number; direction: boolean }

/** Guide and drawn paths are compared at points this far apart. */
export const SAMPLE_STEP = 2;
/** A guide whose ends are closer than this is a loop (o, 0, ه): its direction is judged a quarter of the way round. */
const LOOP_GAP = 20;

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function strokeLength(path: Pt[]): number {
  let len = 0;
  for (let i = 1; i < path.length; i++) len += dist(path[i - 1], path[i]);
  return len;
}

/** Points along `path` every `step` units, keeping both ends. */
export function resample(path: Pt[], step: number): Pt[] {
  if (path.length <= 1) return path.map((p): Pt => [p[0], p[1]]);
  const out: Pt[] = [[path[0][0], path[0][1]]];
  let carried = 0; // distance walked since the last sample
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const seg = dist(a, b);
    let t = step - carried;
    while (t <= seg) {
      out.push([a[0] + ((b[0] - a[0]) * t) / seg, a[1] + ((b[1] - a[1]) * t) / seg]);
      t += step;
    }
    carried = seg - (t - step);
  }
  const last = path[path.length - 1];
  if (dist(out[out.length - 1], last) > 1e-9) out.push([last[0], last[1]]);
  return out;
}

/** The point `share` (0..1) of the way along `path`. */
function pointAt(path: Pt[], share: number): Pt {
  const target = strokeLength(path) * share;
  let walked = 0;
  for (let i = 1; i < path.length; i++) {
    const seg = dist(path[i - 1], path[i]);
    if (walked + seg >= target && seg > 0) {
      const t = (target - walked) / seg;
      return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t];
    }
    walked += seg;
  }
  return path[path.length - 1];
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}

/** Distance from `p` to the nearest of the polylines (a single point counts as a dot). */
function distToPaths(p: Pt, paths: Pt[][]): number {
  let best = Infinity;
  for (const path of paths) {
    if (path.length === 1) best = Math.min(best, dist(p, path[0]));
    for (let i = 1; i < path.length; i++) best = Math.min(best, distToSegment(p, path[i - 1], path[i]));
  }
  return best;
}

/** Share of `samples` within `tolerance` of `paths` (0 when there are no samples). */
function shareNear(samples: Pt[], paths: Pt[][], tolerance: number): number {
  if (samples.length === 0) return 0;
  let near = 0;
  for (const s of samples) if (distToPaths(s, paths) <= tolerance) near++;
  return near / samples.length;
}

export function scoreStroke(guide: Pt[], drawn: Pt[], tolerance: number): StrokeScore {
  if (guide.length === 0 || drawn.length === 0) return { coverage: 0, onPath: 0, rightDirection: false };
  const coverage = shareNear(resample(guide, SAMPLE_STEP), [drawn], tolerance);
  const onPath = shareNear(resample(drawn, SAMPLE_STEP), [guide], tolerance);
  const gStart = guide[0];
  const gEnd = guide[guide.length - 1];
  let rightDirection: boolean;
  if (dist(gStart, gEnd) < LOOP_GAP) {
    // Both ends are in the same place: look at where the finger is a quarter of the way round.
    const q = pointAt(drawn, 0.25);
    rightDirection = dist(q, pointAt(guide, 0.25)) < dist(q, pointAt(guide, 0.75));
  } else {
    rightDirection = dist(drawn[0], gStart) < dist(drawn[0], gEnd);
  }
  return { coverage, onPath, rightDirection };
}

const LEVEL_1: LevelRule = { tolerance: 12, coverage: 0.7, onPath: 0.6, direction: false };
const LEVEL_5: LevelRule = { tolerance: 6, coverage: 0.85, onPath: 0.8, direction: true };
/** Direction counts from this level on. */
const DIRECTION_FROM = 2;

/** How strict tracing is at a level: level 1 and 5 as given, levels 2–4 in between. */
export function levelRule(level: number): LevelRule {
  const l = Math.max(1, Math.min(5, Math.round(level)));
  const t = (l - 1) / 4;
  const mix = (a: number, b: number) => a + (b - a) * t;
  return {
    tolerance: mix(LEVEL_1.tolerance, LEVEL_5.tolerance),
    coverage: mix(LEVEL_1.coverage, LEVEL_5.coverage),
    onPath: mix(LEVEL_1.onPath, LEVEL_5.onPath),
    direction: l >= DIRECTION_FROM,
  };
}

export function strokePasses(s: StrokeScore, level: number): boolean {
  const r = levelRule(level);
  return s.coverage >= r.coverage && s.onPath >= r.onPath && (!r.direction || s.rightDirection);
}

/** Free writing is judged more loosely than tracing: the tolerance is this many times the level's. */
const FREE_TOLERANCE = 1.5;

function bbox(paths: Pt[][]): { x: number; y: number; w: number; h: number } | null {
  const pts = paths.flat();
  if (pts.length === 0) return null;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/**
 * Judges a letter written without a guide: the ink is first moved and scaled (keeping its shape) onto
 * the guide's box, as children write wherever and as big as they like; then the whole ink must cover
 * the guide strokes and stay near them, by the level's rule with a looser tolerance. Direction is not judged.
 */
export function scoreFreeWrite(guide: { points: Pt[] }[], drawn: Pt[][], level: number): boolean {
  const ink = drawn.filter((d) => d.length > 0);
  const g = bbox(guide.map((s) => s.points));
  const d = bbox(ink);
  if (!g || !d) return false;
  const scale = Math.max(d.w, d.h) > 0 ? Math.max(g.w, g.h) / Math.max(d.w, d.h) : 1;
  const gc: Pt = [g.x + g.w / 2, g.y + g.h / 2];
  const dc: Pt = [d.x + d.w / 2, d.y + d.h / 2];
  const fitted = ink.map((path) => path.map((p): Pt => [gc[0] + (p[0] - dc[0]) * scale, gc[1] + (p[1] - dc[1]) * scale]));
  const rule = levelRule(level);
  const tol = rule.tolerance * FREE_TOLERANCE;
  const guidePaths = guide.map((s) => s.points);
  const coverage = shareNear(guidePaths.flatMap((p) => resample(p, SAMPLE_STEP)), fitted, tol);
  const onPath = shareNear(fitted.flatMap((p) => resample(p, SAMPLE_STEP)), guidePaths, tol);
  return coverage >= rule.coverage && onPath >= rule.onPath;
}
