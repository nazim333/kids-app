/** Shown when a screen cannot load its data: the child asks a grown-up, who can retry. */
export function LoadError({ screen, onRetry }: { screen: string; onRetry?: () => void }) {
  return (
    <div data-screen={screen} data-error style={{ padding: '24px', textAlign: 'center' }}>
      <h1 style={{ fontSize: '36px' }}>Something went wrong. Please ask a grown-up.</h1>
      {onRetry && (
        <button data-retry onClick={onRetry} style={{ fontSize: '28px' }}>
          Try again
        </button>
      )}
    </div>
  );
}
