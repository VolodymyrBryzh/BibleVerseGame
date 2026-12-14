import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applySuccessfulAttemptToStreak,
  calculateXpReward,
  diffDays,
  getDateStringForOffset,
  resolveAttemptSuccess,
  resolveCurrentStreak,
  StreakState,
} from '../modules/stats/stats.logic';

describe('stats.logic', () => {
  it('calculates authoritative XP rewards by mode', () => {
    assert.equal(calculateXpReward('word-order', true), 30);
    assert.equal(calculateXpReward('fill-gaps', true), 45);
    assert.equal(calculateXpReward('continue', true), 60);
    assert.equal(calculateXpReward('continue', false), 0);
  });

  it('derives authoritative success from accuracy and rejects spoofed success=true', () => {
    assert.equal(resolveAttemptSuccess('word-order', 1), true);
    assert.equal(resolveAttemptSuccess('word-order', 0.9), false);
    assert.equal(resolveAttemptSuccess('fill-gaps', 0.8), true);
    assert.equal(resolveAttemptSuccess('fill-gaps', 0.79), false);
    assert.equal(resolveAttemptSuccess('continue', 0.85), true);

    // Client sends success=true with low accuracy -> server awards 0 XP
    assert.equal(calculateXpReward('word-order', true, 0.5), 0);
    assert.equal(calculateXpReward('continue', true, 0.2), 0);
    assert.equal(calculateXpReward('continue', false, 0.9), 60);
  });

  it('computes day differences accurately', () => {
    assert.equal(diffDays('2026-11-25', '2026-11-25'), 0);
    assert.equal(diffDays('2026-11-25', '2026-11-24'), 1);
    assert.equal(diffDays('2026-11-25', '2026-11-23'), 2);
  });

  it('formats date strings with timezone offset', () => {
    // 2026-11-25T00:30:00Z with UTC+2 (-120 offset) -> still 2026-11-25
    const ms = Date.parse('2026-11-25T00:30:00Z');
    assert.equal(getDateStringForOffset(ms, -120), '2026-11-25');
    // With UTC-5 (+300 offset) -> 2026-11-24
    assert.equal(getDateStringForOffset(ms, 300), '2026-11-24');
  });

  it('preserves streak within 1 day and expires after 2+ days without freeze', () => {
    const state: StreakState = {
      streak: 5,
      bestStreak: 5,
      lastActiveDate: '2026-11-23',
      lastFreezeDate: '2026-11-20', // freeze used 5 days ago (< 7 day cooldown)
    };

    assert.equal(resolveCurrentStreak(state, '2026-11-23'), 5);
    assert.equal(resolveCurrentStreak(state, '2026-11-24'), 5);
    assert.equal(resolveCurrentStreak(state, '2026-11-25'), 0);
  });

  it('uses streak freeze when exactly 2 days have elapsed and cooldown passed', () => {
    const state: StreakState = {
      streak: 4,
      bestStreak: 6,
      lastActiveDate: '2026-11-23',
      lastFreezeDate: '',
    };

    assert.equal(resolveCurrentStreak(state, '2026-11-25'), 4);

    const next = applySuccessfulAttemptToStreak(state, '2026-11-25');
    assert.equal(next.streak, 5);
    assert.equal(next.bestStreak, 6);
    assert.equal(next.lastActiveDate, '2026-11-25');
    assert.equal(next.lastFreezeDate, '2026-11-25');
  });

  it('increments streak on consecutive days and updates bestStreak', () => {
    const state: StreakState = {
      streak: 3,
      bestStreak: 3,
      lastActiveDate: '2026-11-24',
      lastFreezeDate: '',
    };

    const next = applySuccessfulAttemptToStreak(state, '2026-11-25');
    assert.equal(next.streak, 4);
    assert.equal(next.bestStreak, 4);
    assert.equal(next.lastActiveDate, '2026-11-25');
  });

  it('does not double-increment streak on the same day', () => {
    const state: StreakState = {
      streak: 4,
      bestStreak: 4,
      lastActiveDate: '2026-11-25',
      lastFreezeDate: '',
    };

    const next = applySuccessfulAttemptToStreak(state, '2026-11-25');
    assert.equal(next.streak, 4);
  });
});
