import { pieceById } from '../content/pieces';

/** Original simple drawing of the Maqam Echahid: three tall leaves rising to meet, on a base. */
function Maqam({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 60 80" width={size} height={size} aria-hidden="true" style={{ display: 'block' }}>
      <path d="M26 70 Q28 32 30 6 Q32 32 34 70 Z" fill="#d9d3c7" />
      <path d="M10 70 Q13 32 30 6 Q22 36 23 70 Z" fill="#f4efe6" stroke="#a89f90" stroke-width="1.2" />
      <path d="M50 70 Q47 32 30 6 Q38 36 37 70 Z" fill="#f4efe6" stroke="#a89f90" stroke-width="1.2" />
      <ellipse cx="30" cy="22" rx="6" ry="2.5" fill="none" stroke="#a89f90" stroke-width="1.2" />
      <rect x="4" y="69" width="52" height="9" rx="2" fill="#c9b79c" />
    </svg>
  );
}

export function PieceIcon({ pieceId, size = 56 }: { pieceId: string; size?: number }) {
  const piece = pieceById(pieceId);
  if (piece?.art === 'maqam') return <Maqam size={size} />;
  return (
    <span aria-hidden="true" style={{ fontSize: `${size * 0.85}px`, lineHeight: `${size}px`, display: 'block' }}>
      {piece?.emoji ?? '❓'}
    </span>
  );
}
