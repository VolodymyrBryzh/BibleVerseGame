/**
 * Validated runtime environment configuration for the backend API.
 */
const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5005',
  'http://127.0.0.1:5005',
  'http://localhost:5173',
  'https://bible-verse-game-seven.web.app',
  'https://bible-verse-game-seven.firebaseapp.com',
  'https://bible-verse-game-seven.vercel.app',
];

function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw || !raw.trim()) return DEFAULT_ALLOWED_ORIGINS;
  const custom = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...custom]));
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw || '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: parsePositiveInt(process.env.PORT, 8080),
  allowedOrigins: parseAllowedOrigins(process.env.ALLOWED_ORIGINS),
  rateLimitWindowMs: parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 60_000),
  rateLimitMaxStandard: parsePositiveInt(process.env.RATE_LIMIT_MAX_STANDARD, 120),
  rateLimitMaxWrite: parsePositiveInt(process.env.RATE_LIMIT_MAX_WRITE, 60),
  rateLimitMaxImport: parsePositiveInt(process.env.RATE_LIMIT_MAX_IMPORT, 10),
} as const;
