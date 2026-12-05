export const USAGE_TIME_ZONE = 'Europe/Berlin';
export const USAGE_MONTH = /^20\d{2}-(0[1-9]|1[0-2])$/;

const calendarDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: USAGE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: USAGE_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});

function offsetAt(utc: number): number {
  const values = Object.fromEntries(clock.formatToParts(utc).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute) - utc;
}

function utcMidnight(day: string): string {
  const utc = Date.parse(day + 'T00:00:00Z');
  const approximate = utc - offsetAt(utc);
  return new Date(utc - offsetAt(approximate)).toISOString().slice(0, 19).replace('T', ' ');
}

export function usageMonthAt(date: Date): string {
  return calendarDate.format(date).slice(0, 7);
}

export function usageCalendar(requestedMonth?: string, now = new Date()) {
  const today = calendarDate.format(now);
  const currentMonth = today.slice(0, 7);
  const month = requestedMonth ?? currentMonth;
  if (!USAGE_MONTH.test(month) || month > currentMonth) return null;

  const [year, monthNumber] = month.split('-').map(Number);
  const dayCount = month === currentMonth ? Number(today.slice(8)) : new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const dayAt = (index: number) => new Date(Date.UTC(year, monthNumber - 1, index)).toISOString().slice(0, 10);
  const days = Array.from({ length: dayCount }, (_, index) => ({
    date: dayAt(index + 1),
    endsAt: utcMidnight(dayAt(index + 2)),
  }));
  return {
    today, month, currentMonth,
    startsAt: utcMidnight(dayAt(1)),
    endsAt: days[days.length - 1].endsAt,
    days,
  };
}
