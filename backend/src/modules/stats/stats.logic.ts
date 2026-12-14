import { GAME_RULES } from '../../config/game';

export interface StreakState {
  streak: number;
  bestStreak: number;
  lastActiveDate: string;
  lastFreezeDate: string;
}

export interface StatsMetadata extends StreakState {
  xp: number;
  lastUpdated: number;
}

/**
 * Formats a Date shifted by an optional client timezone offset (in minutes,
 * matching Date.prototype.getTimezoneOffset() or explicit UTC offset).
 */
export function getDateStringForOffset(nowMs: number, tzOffsetMinutes = 0): string {
  const shifted = new Date(nowMs - tzOffsetMinutes * 60_000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Computes day difference between two YYYY-MM-DD strings.
 */
export function diffDays(laterDate: string, earlierDate: string): number {
  const laterMs = Date.parse(`${laterDate}T00:00:00Z`);
  const earlierMs = Date.parse(`${earlierDate}T00:00:00Z`);
  return Math.floor((laterMs - earlierMs) / GAME_RULES.ONE_DAY_MS);
}

/**
 * Checks if a user's streak has expired as of `today`.
 */
export function resolveCurrentStreak(state: StreakState, today: string): number {
  if (!state.lastActiveDate || state.streak === 0) return 0;
  if (state.lastActiveDate === today) return state.streak;

  const daysBetween = diffDays(today, state.lastActiveDate);
  if (daysBetween <= 1) return state.streak;

  if (daysBetween === 2) {
    const freezeUsable =
      !state.lastFreezeDate ||
      diffDays(today, state.lastFreezeDate) >= GAME_RULES.FREEZE_COOLDOWN_DAYS;
    if (freezeUsable) return state.streak;
  }

  return 0;
}

/**
 * Computes the next streak state after a successful attempt on `today`.
 */
export function applySuccessfulAttemptToStreak(
  current: StreakState,
  today: string
): StreakState {
  if (current.lastActiveDate === today) {
    return {
      ...current,
      bestStreak: Math.max(current.bestStreak, current.streak),
    };
  }

  let nextStreak = 1;
  let nextFreezeDate = current.lastFreezeDate;

  if (current.lastActiveDate) {
    const daysBetween = diffDays(today, current.lastActiveDate);
    if (daysBetween === 1) {
      nextStreak = current.streak + 1;
    } else if (daysBetween === 2) {
      const freezeUsable =
        !current.lastFreezeDate ||
        diffDays(today, current.lastFreezeDate) >= GAME_RULES.FREEZE_COOLDOWN_DAYS;
      if (freezeUsable) {
        nextStreak = current.streak + 1;
        nextFreezeDate = today;
      }
    }
  }

  const nextBest = Math.max(current.bestStreak, nextStreak);
  return {
    streak: nextStreak,
    bestStreak: nextBest,
    lastActiveDate: today,
    lastFreezeDate: nextFreezeDate,
  };
}

/**
 * Authoritative server-side check of whether an attempt's accuracy meets
 * the passing threshold for its game mode.
 */
export function resolveAttemptSuccess(mode: string, accuracy: number): boolean {
  if (!Number.isFinite(accuracy)) return false;
  if (mode === 'word-order') {
    return accuracy >= 1;
  }
  return accuracy >= GAME_RULES.PASSING_ACCURACY;
}

/**
 * Authoritative server-side XP reward calculation.
 * When `accuracy` is provided, `success` is derived authoritatively from `mode` and `accuracy`.
 */
export function calculateXpReward(mode: string, success: boolean, accuracy?: number): number {
  const passed = accuracy !== undefined ? resolveAttemptSuccess(mode, accuracy) : success;
  if (!passed) return 0;
  return GAME_RULES.XP_REWARDS[mode] ?? GAME_RULES.DEFAULT_XP_REWARD;
}
