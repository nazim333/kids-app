import { render } from '@testing-library/preact';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app';

describe('App', () => {
  it('app renders the who-is-playing screen first', () => {
    const { container } = render(<App />);
    expect(container.querySelector('[data-screen="who"]')).not.toBeNull();
  });
});
