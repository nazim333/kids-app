import type { ComponentChildren } from 'preact';

/** Plain, grown-up styling shared by the parent pages (still finger-sized for the iPad). */
export const btn = {
  fontSize: '20px', minHeight: '48px', padding: '8px 16px', borderRadius: '10px',
  border: '2px solid #8d99ae', background: '#fff', cursor: 'pointer',
} as const;
export const primaryBtn = { ...btn, background: '#8ecae6', borderColor: '#219ebc' } as const;
export const dangerBtn = { ...btn, background: '#ffccd5', borderColor: '#c9184a' } as const;

export function Section({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section style={{ margin: '0 0 24px', padding: '16px', background: '#fff', borderRadius: '12px', border: '1px solid #ddd' }}>
      <h2 style={{ margin: '0 0 12px', fontSize: '22px' }}>{title}</h2>
      {children}
    </section>
  );
}

/** A status line; errors are red and announced. */
export function Message({ text, error, attr }: { text: string; error?: boolean; attr: string }) {
  if (!text) return null;
  return (
    <p {...{ [attr]: '' }} role={error ? 'alert' : 'status'} style={{ fontSize: '18px', color: error ? '#b00020' : '#2d6a4f' }}>
      {text}
    </p>
  );
}
