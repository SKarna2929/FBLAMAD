import { z } from 'zod';

/**
 * All configuration comes from environment variables, validated once at start-up. A missing or
 * malformed value stops the process with a clear message instead of failing later at runtime.
 */
const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(0).max(65535).default(8080),
  HOST: z.string().default('0.0.0.0'),
  /** Public base URL, used as the token issuer. */
  PUBLIC_URL: z.string().url().default('http://localhost:8080'),

  DATABASE_URL: z.string().optional(),
  DATABASE_SSL: z.enum(['true', 'false']).default('false'),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  /** Role assumed inside every transaction so row-level security applies. Empty disables it. */
  DB_APP_ROLE: z.string().default('twg_app'),

  REDIS_URL: z.string().optional(),

  /** ES256 private key (PKCS#8 PEM). Required in production; generated per start otherwise. */
  JWT_PRIVATE_KEY: z.string().optional(),
  JWT_KEY_ID: z.string().default('dev'),
  ACCESS_TOKEN_TTL_SEC: z.coerce.number().int().min(60).max(3600).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  REFRESH_TOKEN_ABSOLUTE_DAYS: z.coerce.number().int().min(1).max(365).default(90),

  GOOGLE_CLIENT_IDS: z.string().default(''),
  APPLE_CLIENT_IDS: z.string().default(''),

  /** Exact web origins allowed by CORS (comma-separated). The mobile app needs none. */
  CORS_ORIGINS: z.string().default(''),
  /** Set when a proxy / load balancer sits in front, so client IPs are read from X-Forwarded-For. */
  TRUST_PROXY: z.enum(['true', 'false']).default('false'),

  HIBP_ENABLED: z.enum(['true', 'false']).default('false'),
  SENTRY_DSN: z.string().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export interface Config {
  env: 'development' | 'test' | 'production';
  port: number;
  host: string;
  publicUrl: string;
  databaseUrl: string | null;
  databaseSsl: boolean;
  databasePoolMax: number;
  dbAppRole: string | null;
  redisUrl: string | null;
  jwtPrivateKey: string | null;
  jwtKeyId: string;
  accessTtlSec: number;
  refreshTtlMs: number;
  refreshAbsoluteMs: number;
  googleClientIds: string[];
  appleClientIds: string[];
  corsOrigins: string[];
  trustProxy: boolean;
  hibpEnabled: boolean;
  sentryDsn: string | null;
  logLevel: string;
}

const list = (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean);
const DAY = 86_400_000;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = Env.safeParse(env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid configuration:\n${lines}`);
  }
  const e = parsed.data;
  if (e.NODE_ENV === 'production') {
    const missing = [!e.DATABASE_URL && 'DATABASE_URL', !e.JWT_PRIVATE_KEY && 'JWT_PRIVATE_KEY'].filter(Boolean);
    if (missing.length) throw new Error(`Missing required production configuration: ${missing.join(', ')}`);
  }
  return {
    env: e.NODE_ENV,
    port: e.PORT,
    host: e.HOST,
    publicUrl: e.PUBLIC_URL.replace(/\/$/, ''),
    databaseUrl: e.DATABASE_URL ?? null,
    databaseSsl: e.DATABASE_SSL === 'true',
    databasePoolMax: e.DATABASE_POOL_MAX,
    dbAppRole: e.DB_APP_ROLE || null,
    redisUrl: e.REDIS_URL ?? null,
    jwtPrivateKey: e.JWT_PRIVATE_KEY ? e.JWT_PRIVATE_KEY.replace(/\n/g, '\n') : null,
    jwtKeyId: e.JWT_KEY_ID,
    accessTtlSec: e.ACCESS_TOKEN_TTL_SEC,
    refreshTtlMs: e.REFRESH_TOKEN_TTL_DAYS * DAY,
    refreshAbsoluteMs: e.REFRESH_TOKEN_ABSOLUTE_DAYS * DAY,
    googleClientIds: list(e.GOOGLE_CLIENT_IDS),
    appleClientIds: list(e.APPLE_CLIENT_IDS),
    corsOrigins: list(e.CORS_ORIGINS),
    trustProxy: e.TRUST_PROXY === 'true',
    hibpEnabled: e.HIBP_ENABLED === 'true',
    sentryDsn: e.SENTRY_DSN ?? null,
    logLevel: e.LOG_LEVEL,
  };
}
