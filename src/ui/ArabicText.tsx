import type { JSX } from 'preact';

/** The bundled Arabic font first (its file arrives later), then the iPad's own Arabic fonts. */
export const ARABIC_FONT = '"Noto Naskh Arabic", "Geeza Pro", "Damascus", serif';

/** A block of Arabic text: right-to-left, in the Arabic font. The surrounding UI stays left-to-right. */
export function Ar({ text, size, style }: { text: string; size: number; style?: JSX.CSSProperties }) {
  return (
    <span lang="ar" dir="rtl" style={{ fontFamily: ARABIC_FONT, fontSize: `${size}px`, lineHeight: 1.5, display: 'inline-block', ...style }}>
      {text}
    </span>
  );
}
