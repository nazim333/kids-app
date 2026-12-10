import { CREDITS } from '../../content/credits';
import { Section } from './parentUi';

/** Who made the openly licensed sounds, pictures and fonts in the app. */
export function Credits() {
  return (
    <div data-credits>
      <Section title="Credits">
        {CREDITS.length === 0 ? (
          <p data-credits-empty>Nothing to credit yet: everything in the app so far was made for it.</p>
        ) : (
          <ul>
            {CREDITS.map((c) => (
              <li key={`${c.what}-${c.author}`}>
                <strong>{c.what}</strong> by {c.author}, {c.licence}
                {c.url && <> (<a href={c.url} target="_blank" rel="noreferrer">source</a>)</>}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
