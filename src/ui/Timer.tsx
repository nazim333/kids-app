/** A gentle sand timer shown when a few minutes are left. */
export function Timer() {
  return (
    <div data-timer role="img" aria-label="Almost time to finish"
      style={{ position: 'fixed', top: '16px', right: '16px', fontSize: '48px', zIndex: 6, opacity: 0.85, pointerEvents: 'none' }}>
      {'⏳'}
    </div>
  );
}