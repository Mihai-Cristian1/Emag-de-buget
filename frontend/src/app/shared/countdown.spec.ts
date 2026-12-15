import { formatRemaining, isPast } from './countdown';

describe('countdown helpers', () => {
  const base = Date.parse('2026-12-15T12:00:00.000Z');

  it('formats remaining time in hours, minutes, and seconds', () => {
    expect(formatRemaining('2026-12-15T12:00:05.000Z', base)).toBe('5s');
    expect(formatRemaining('2026-12-15T12:02:05.000Z', base)).toBe('2m 5s');
    expect(formatRemaining('2026-12-15T14:03:05.000Z', base)).toBe('2h 3m 5s');
    expect(formatRemaining('2026-12-15T11:59:59.000Z', base)).toBe('0s');
    expect(formatRemaining('not-a-date', base)).toBe('0s');
  });

  it('detects past or invalid timestamps', () => {
    expect(isPast('2026-12-15T11:59:59.000Z', base)).toBe(true);
    expect(isPast('2026-12-15T12:00:01.000Z', base)).toBe(false);
    expect(isPast('bad-date', base)).toBe(true);
  });
});
