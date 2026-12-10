import { describe, it, expect } from 'vitest';
import { today, addDays } from '../../src/logic/dates';

describe('dates', () => {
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