import { say } from '../audio/clips';
import type { Lang } from '../data/types';

export function SpeakButton(props: { clipId?: string; text?: string; lang: Lang; label: string; size?: number }) {
  const { clipId, text, lang, label, size = 72 } = props;
  return (
    <button
      type="button"
      data-speak
      aria-label={label}
      onClick={() => void say({ clipId, text, lang })}
      style={{
        width: `${size}px`, height: `${size}px`, borderRadius: '50%', border: '4px solid #ffb703',
        background: '#fff', fontSize: `${size / 2}px`, cursor: 'pointer',
      }}
    >
      {'\u{1F50A}'}
    </button>
  );
}