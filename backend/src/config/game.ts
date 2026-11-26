/**
 * Authoritative server-side game rules, limits, and XP constants.
 * Kept on the backend so clients cannot tamper with rewards or costs.
 */
export const GAME_RULES = {
  XP_REWARDS: {
    'word-order': 30,
    'fill-gaps': 45,
    continue: 60,
  } as Record<string, number>,
  DEFAULT_XP_REWARD: 30,
  HINT_COST: 5,
  PASSING_ACCURACY: 0.8,
  FREEZE_COOLDOWN_DAYS: 7,
  ACTIVITY_DAYS: 14,
  MAX_BATCH_IMPORT: 200,
  MAX_VERSES_PAGE_LIMIT: 200,
  MAX_ATTEMPTS_PAGE_LIMIT: 200,
  ONE_DAY_MS: 86_400_000,
} as const;

export const ALLOWED_GAME_MODES = ['word-order', 'fill-gaps', 'continue'] as const;
export type GameMode = (typeof ALLOWED_GAME_MODES)[number];
