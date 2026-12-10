/**
 * Tracing stroke data. Coordinates are in a 0..100 box (y grows downwards) laid over the glyph as
 * `GlyphArt` draws it with `GLYPH_FONT`; change one and the other must be re-checked on `/#/dev/strokes`.
 */
export interface StrokeGlyph {
  id: string;
  /** In writing order; each stroke's points run in the direction the finger moves. */
  strokes: { points: [number, number][] }[];
  /** Dots tapped after the body (ب ت ث …, i, j). */
  dots?: [number, number][];
}

export type Script = 'arabic' | 'latin' | 'digits';

/** How the glyph is drawn in the box: font, size and baseline in box units, centred at x = 50. */
export const GLYPH_FONT: Record<Script, { family: string; size: number; baseline: number }> = {
  arabic: { family: '"Noto Naskh Arabic"', size: 64, baseline: 55 },
  latin: { family: 'Andika', size: 84, baseline: 72 },
  digits: { family: 'Andika', size: 84, baseline: 72 },
};
