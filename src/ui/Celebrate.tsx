import { useEffect } from 'preact/hooks';
import { speak } from '../audio/speech';
import { pieceById } from '../content/pieces';
import { STICKERS } from '../content/stickers';
import { PieceIcon } from './PieceIcon';

/** After an activity: praise, any stickers earned, and 3 presents for the island to pick from. */
export function Celebrate(props: {
  choices: string[];
  stickers: string[];
  planBonus: boolean;
  rate: number;
  busy?: boolean;
  onPick(pieceId: string | null): void;
}) {
  const { choices, stickers, planBonus, rate, busy, onPick } = props;

  useEffect(() => {
    const parts = ['Well done!'];
    if (planBonus) parts.push("You finished today's plan!");
    if (stickers.length) parts.push(stickers.length > 1 ? 'You got new stickers!' : 'You got a new sticker!');
    parts.push(choices.length ? 'Pick a present for your island.' : 'Back to your island!');
    void speak(parts.join(' '), 'en', { rate });
  }, []);

  return (
    <div data-celebrate style={{ textAlign: 'center', padding: '24px' }}>
      <div style={{ fontSize: '120px' }} aria-hidden="true">{planBonus ? '\u{1F389}\u{1F4CB}' : '\u{1F389}'}</div>

      {stickers.length > 0 && (
        <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', margin: '12px 0' }}>
          {stickers.map((id) => {
            const s = STICKERS.find((x) => x.id === id);
            return (
              <button key={id} data-earned-sticker={id} aria-label={s?.label ?? id} onClick={() => s && void speak(s.label, 'en', { rate })}
                style={{ width: '100px', height: '100px', borderRadius: '50%', border: '4px solid #ffb703', background: '#fff', fontSize: '56px' }}>
                {s?.emoji ?? '⭐'}
              </button>
            );
          })}
        </div>
      )}

      <div style={{ display: 'flex', gap: '32px', justifyContent: 'center', marginTop: '24px' }}>
        {choices.length === 0 ? (
          <button data-choice-none aria-label="Back to my island" disabled={busy} onClick={() => onPick(null)}
            style={{ width: '160px', height: '160px', borderRadius: '32px', border: '6px solid #ffb703', background: '#fff', fontSize: '96px' }}>
            {'\u{1F3DD}️'}
          </button>
        ) : (
          choices.map((id) => (
            <button
              key={id}
              data-choice={id}
              aria-label={pieceById(id)?.label.en ?? id}
              disabled={busy}
              onClick={() => {
                const label = pieceById(id)?.label.en;
                if (label) void speak(label, 'en', { rate });
                onPick(id);
              }}
              style={{
                width: '170px', height: '170px', borderRadius: '32px', border: '6px solid #ffb703', background: '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
              }}
            >
              <PieceIcon pieceId={id} size={110} />
            </button>
          ))
        )}
      </div>
    </div>
  );
}
