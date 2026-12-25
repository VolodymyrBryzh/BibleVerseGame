import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REMINDER_TIME,
  DEFAULT_TIME_ZONE,
  isReminderDue,
  isValidTimeZone,
  parseReminderTime,
} from '../modules/notifications/notifications.time';

describe('notification local reminder time', () => {
  it('matches reminder time in the user timezone across DST', () => {
    // Winter: Europe/Kyiv = UTC+2 -> 09:00 local = 07:00 UTC
    assert.equal(isReminderDue('09:00', 'Europe/Kyiv', new Date('2026-01-15T07:00:00Z')).due, true);
    assert.equal(isReminderDue('09:00', 'Europe/Kyiv', new Date('2026-01-15T06:45:00Z')).due, false);

    // Summer: Europe/Kyiv = UTC+3 -> 09:00 local = 06:00 UTC
    assert.equal(isReminderDue('09:00', 'Europe/Kyiv', new Date('2026-07-15T06:00:00Z')).due, true);
    assert.equal(isReminderDue('09:00', 'Europe/Kyiv', new Date('2026-07-15T07:00:00Z')).due, false);
  });

  it('supports timezones with non-whole-hour offsets', () => {
    // Asia/Kolkata = UTC+5:30 -> 18:30 local = 13:00 UTC
    assert.equal(isReminderDue('18:30', 'Asia/Kolkata', new Date('2026-03-01T13:00:00Z')).due, true);
    assert.equal(isReminderDue('18:30', 'Asia/Kolkata', new Date('2026-03-01T12:45:00Z')).due, false);
  });

  it('returns the local date for once-per-day deduplication', () => {
    const late = isReminderDue('09:00', 'Europe/Kyiv', new Date('2026-01-15T23:30:00Z'));
    assert.equal(late.due, false);
    assert.equal(late.localDate, '2026-01-16');

    const due = isReminderDue('09:00', 'Europe/Kyiv', new Date('2026-01-16T07:00:00Z'));
    assert.equal(due.due, true);
    assert.equal(due.localDate, '2026-01-16');
  });

  it('allows scheduler jitter and validates inputs', () => {
    assert.equal(isReminderDue('09:00', 'Europe/Kyiv', new Date('2026-01-15T07:10:00Z')).due, true);
    assert.equal(isReminderDue('09:00', 'Europe/Kyiv', new Date('2026-01-15T07:11:00Z')).due, false);

    assert.equal(isValidTimeZone('Europe/Kyiv'), true);
    assert.equal(isValidTimeZone('Not/AZone'), false);
    assert.equal(parseReminderTime('23:45'), 1425);
    assert.equal(parseReminderTime('25:00'), null);
    assert.equal(DEFAULT_REMINDER_TIME, '09:00');
    assert.equal(DEFAULT_TIME_ZONE, 'Europe/Kyiv');
  });
});
