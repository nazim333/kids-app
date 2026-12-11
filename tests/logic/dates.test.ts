import { describe, it, expect } from 'vitest';
import { today, addDays } from '../../src/logic/dates';

describe('dates', () => {
  it('tests run in a fixed time zone (Asia/Dubai, UTC+4), whatever the computer is set to', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('Asia/Dubai');
    expect(new Date(Date.UTC(2026, 6, 1)).getTimezoneOffset()).toBe(-240);
    // 21:30 UTC is already the next day in Dubai.
    expect(today(new Date(Date.UTC(2026, 11, 10, 21, 30)))).toBe('2026-12-11');
  });

  it('today uses local date at 23:59 and 00:01', () => {
    expect(today(new Date(2026, 11, 10, 23, 59))).toBe('2026-12-10');
    expect(today(new Date(2026, 11, 11, 0, 1))).toBe('2026-12-11');
  });

  it('addDays crosses month and year ends', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-12-10', 30)).toBe('2027-01-09');
    expect(addDays('2024-02-28', 2)).toBe('2024-03-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
