import { useState } from 'preact/hooks';
import { go } from '../../app';
import { makeLockQuestion, parentUnlocked } from '../../logic/parentLock';
import { btn } from './parentUi';

/** A grown-up sum in front of the parent area and profile editing. A wrong tap goes back to the children. */
export function ParentLock() {
  const [q] = useState(() => makeLockQuestion());
  return (
    <div data-screen="parentLock" style={{ padding: '24px', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: '28px' }}>For grown-ups</h1>
      <p data-lock-question data-a={q.a} data-b={q.b} style={{ fontSize: '40px', fontWeight: 700 }}>
        {q.a} × {q.b} = ?
      </p>
      <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', flexWrap: 'wrap' }}>
        {q.options.map((n) => (
          <button
            key={n}
            data-lock-option={n}
            onClick={() => {
              if (n === q.answer) parentUnlocked.value = true;
              else go({ name: 'who' });
            }}
            style={{ ...btn, fontSize: '32px', minWidth: '120px', minHeight: '80px' }}
          >
            {n}
          </button>
        ))}
      </div>
      <button data-lock-back onClick={() => go({ name: 'who' })} style={{ ...btn, marginTop: '32px' }}>Back</button>
    </div>
  );
}
