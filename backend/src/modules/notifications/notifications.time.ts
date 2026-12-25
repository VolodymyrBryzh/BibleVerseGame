export const DEFAULT_REMINDER_TIME = '09:00';
export const DEFAULT_TIME_ZONE = 'Europe/Kyiv';

// The scheduler runs every 15 minutes; allow some jitter around the target time.
// Duplicate sends for the same local day are prevented via `lastSentDate`.
export const REMINDER_TOLERANCE_MINUTES = 10;

export interface LocalDateTime {
  date: string;
  minutes: number;
}

export function parseReminderTime(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function getLocalDateTime(
  timeZone: string,
  now: Date = new Date()
): LocalDateTime | null {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);

    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)?.value;

    const year = get('year');
    const month = get('month');
    const day = get('day');
    const hour = get('hour');
    const minute = get('minute');

    if (!year || !month || !day || !hour || !minute) return null;

    return {
      date: `${year}-${month}-${day}`,
      minutes: (Number(hour) % 24) * 60 + Number(minute),
    };
  } catch {
    return null;
  }
}

export function isReminderDue(
  reminderTime: string,
  timeZone: string,
  now: Date = new Date()
): { due: boolean; localDate: string | null; minuteOfDay: number | null } {
  const target = parseReminderTime(reminderTime);
  const local = getLocalDateTime(timeZone, now);

  if (target === null || !local) {
    return { due: false, localDate: null, minuteOfDay: null };
  }

  const diff = Math.abs(local.minutes - target);
  return {
    due: diff <= REMINDER_TOLERANCE_MINUTES,
    localDate: local.date,
    minuteOfDay: local.minutes,
  };
}
