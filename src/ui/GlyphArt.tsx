import { letterById } from '../content/arabicLetters';
import { GLYPH_FONT, type Script } from '../content/strokes/types';
import { ARABIC_FONT } from './ArabicText';

const LATIN_FONT = 'Andika, "Avenir Next", system-ui, sans-serif';

/** The character a tracing glyph id stands for: an Arabic letter id, a Latin letter, or a digit. */
export function glyphChar(script: Script, id: string): string {
  if (script !== 'arabic') return id;
  const l = letterById(id);
  if (!l) throw new Error(`Unknown Arabic letter "${id}"`);
  return l.char;
}

/**
 * The glyph in its font, inside an SVG whose viewBox is the 0..100 tracing box. The stroke data is
 * authored against exactly this drawing.
 */
export function GlyphArt({ script, id, fill }: { script: Script; id: string; fill: string }) {
  const f = GLYPH_FONT[script];
  const arabic = script === 'arabic';
  return (
    <text x={50} y={f.baseline} text-anchor="middle" font-size={f.size} fill={fill}
      lang={arabic ? 'ar' : 'en'} dir={arabic ? 'rtl' : 'ltr'} direction={arabic ? 'rtl' : 'ltr'} data-glyph-art={id}
      style={{ fontFamily: arabic ? ARABIC_FONT : LATIN_FONT }}>
      {glyphChar(script, id)}
    </text>
  );
}
