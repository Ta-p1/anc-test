const BANGKOK_TIMEZONE = 'Asia/Bangkok';
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

/**
 * Parse a YYYY-MM-DD string into a validated calendar date, or null if invalid
 * (e.g. 2025-02-30 or 2025-13-01).
 */
export function parseValidDate(dateStr: string): CalendarDate | null {
  const match = DATE_REGEX.exec(dateStr);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() + 1 !== month ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/**
 * Return the current calendar date in Asia/Bangkok timezone.
 */
export function getBangkokToday(now: Date = new Date()): CalendarDate {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: BANGKOK_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const parts = formatter.formatToParts(now);
  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);

  return { year, month, day };
}

function compareCalendarDates(a: CalendarDate, b: CalendarDate): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

/**
 * Check whether a YYYY-MM-DD date string is strictly after today in Asia/Bangkok.
 */
export function isFutureDate(dateStr: string, now: Date = new Date()): boolean {
  const parsed = parseValidDate(dateStr);
  if (!parsed) {
    return false;
  }
  const today = getBangkokToday(now);
  return compareCalendarDates(parsed, today) > 0;
}

/**
 * Calculate completed years of age as of current Asia/Bangkok date.
 * Throws if the date string is invalid or in the future.
 */
export function calculateAgeAtBangkokDate(
  dateOfBirth: string,
  now: Date = new Date(),
): number {
  const dob = parseValidDate(dateOfBirth);
  if (!dob) {
    throw new Error(`Invalid date_of_birth: ${dateOfBirth}`);
  }

  const today = getBangkokToday(now);
  if (compareCalendarDates(dob, today) > 0) {
    throw new Error(`date_of_birth cannot be in the future: ${dateOfBirth}`);
  }

  let age = today.year - dob.year;
  if (
    today.month < dob.month ||
    (today.month === dob.month && today.day < dob.day)
  ) {
    age -= 1;
  }

  return age;
}
