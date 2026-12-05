import { expect, test } from 'bun:test';
import { usageCalendar } from './usageCalendar';

test('the first local day of December starts on the previous UTC date', () => {
  const calendar = usageCalendar(undefined, new Date('2026-11-30T23:30:00Z'));
  expect(calendar?.month).toBe('2026-12');
  expect(calendar?.startsAt).toBe('2026-11-30 23:00:00');
  expect(calendar?.days).toEqual([{ date: '2026-12-01', endsAt: '2026-12-01 23:00:00' }]);
});

test('Berlin month boundaries retain both sides of daylight saving changes', () => {
  const now = new Date('2026-12-05T17:00:00Z');
  const spring = usageCalendar('2026-03', now);
  const fall = usageCalendar('2026-10', now);
  expect(spring?.days.slice(27, 29)).toEqual([
    { date: '2026-03-28', endsAt: '2026-03-28 23:00:00' },
    { date: '2026-03-29', endsAt: '2026-03-29 22:00:00' },
  ]);
  expect(fall?.days.slice(23, 25)).toEqual([
    { date: '2026-10-24', endsAt: '2026-10-24 22:00:00' },
    { date: '2026-10-25', endsAt: '2026-10-25 23:00:00' },
  ]);
  expect(usageCalendar('2027-01', now)).toBeNull();
});
