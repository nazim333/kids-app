import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';

// Date tests must not depend on the computer's time zone: run them in the family's (UAE, no DST).
// Set before the test workers start so they inherit it; `test.env` sets it inside each worker too.
const TZ = 'Asia/Dubai';
process.env.TZ = TZ;

export default defineConfig({
  plugins: [preact()],
  test: {
    environment: 'happy-dom',
    include: ['tests/**/*.test.{ts,tsx}'],
    env: { TZ },
  },
});
