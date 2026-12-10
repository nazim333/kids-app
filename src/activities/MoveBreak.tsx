import { useEffect, useState } from 'preact/hooks';
import { speak } from '../audio/speech';

export const MOVES: { emoji: string; text: string }[] = [
  { emoji: '\u{1F998}', text: 'Jump up and down!' },
  { emoji: '\u{1F646}', text: 'Stretch up to the sky!' },
  { emoji: '\u{1F9A9}', text: 'Balance on one foot!' },
  { emoji: '\u{1F9B6}', text: 'Touch your toes!' },
  { emoji: '\u{1F300}', text: 'Turn around slowly!' },
  { emoji: '\u{1F941}', text: 'March on the spot!' },
  { emoji: '\u{1F426}', text: 'Flap your arms like a bird!' },
  { emoji: '\u{1F430}', text: 'Hop like a bunny!' },
  { emoji: '\u{1F418}', text: 'Stomp like an elephant!' },
  { emoji: '\u{1FAB1}', text: 'Wiggle like a worm!' },
  { emoji: '⭕', text: 'Make big circles with your arms!' },
  { emoji: '\u{1F333}', text: 'Sway like a tree in the wind!' },
];

const SECONDS = 20;
const COUNT = 3;

function pickMoves(): typeof MOVES {
  const pool = [...MOVES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, COUNT);
}

/** Sand timer: the top empties into the bottom as `left` goes from 1 to 0. */
function SandTimer({ left }: { left: number }) {
  const top = 34 * left;
  const bottom = 34 * (1 - left);
  return (
    <svg viewBox="0 0 60 90" width="90" height="135" aria-hidden="true">
      <clipPath id="sand-top"><path d="M10 8 H50 L30 45 Z" /></clipPath>
      <clipPath id="sand-bottom"><path d="M30 45 L50 82 H10 Z" /></clipPath>
      <rect x="10" y={45 - top} width="40" height={top} fill="#e9c46a" clip-path="url(#sand-top)" />
      <rect x="10" y={82 - bottom} width="40" height={bottom} fill="#e9c46a" clip-path="url(#sand-bottom)" />
      <path d="M10 8 H50 L30 45 L50 82 H10 L30 45 Z" fill="none" stroke="#7f5539" stroke-width="3" stroke-linejoin="round" />
      <rect x="6" y="3" width="48" height="6" rx="2" fill="#7f5539" />
      <rect x="6" y="81" width="48" height="6" rx="2" fill="#7f5539" />
    </svg>
  );
}

/** A short off-screen break: 3 moves, each spoken and shown for 20 seconds. */
export function MoveBreak({ rate, onDone }: { rate: number; onDone(): void }) {
  const [moves] = useState(pickMoves);
  const [index, setIndex] = useState(0);
  const [left, setLeft] = useState(SECONDS);
  const move = moves[index];

  const next = () => {
    if (index + 1 >= moves.length) onDone();
    else {
      setIndex(index + 1);
      setLeft(SECONDS);
    }
  };

  useEffect(() => {
    void speak(index === 0 ? `Time to move! ${move.text}` : move.text, 'en', { rate });
    const timer = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [index]);

  useEffect(() => {
    if (left === 0) next();
  }, [left]);

  return (
    <div data-move-break style={{ textAlign: 'center', padding: '24px' }}>
      <button data-move aria-label={move.text} onClick={() => void speak(move.text, 'en', { rate })}
        style={{ fontSize: '180px', background: 'none', border: 'none', cursor: 'pointer' }}>
        {move.emoji}
      </button>
      <div><SandTimer left={left / SECONDS} /></div>
      <button data-next aria-label="Next" onClick={next}
        style={{ marginTop: '16px', width: '96px', height: '96px', borderRadius: '50%', border: '4px solid #fff', background: '#2a9d8f', fontSize: '52px' }}>
        {'⏭️'}
      </button>
    </div>
  );
}
