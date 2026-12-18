/**
 * Per-IP attempt limiter for the sign-in, sign-up and password-reset routes,
 * so nobody can guess passwords or registration keys at machine speed.
 *
 * Attempts are counted in the database (`auth_attempts`), so the limit holds
 * across every server instance; on Vercel each request can land on a
 * different, short-lived instance, and an in-memory count would reset all the
 * time. If the database can't be reached, the in-memory count below is used
 * so sign-in still works.
 */

import { pool } from '@/db/index';

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/** IP of the caller, from the proxy headers when present. */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

/**
 * Records one attempt for `key` and says whether it is allowed. Returns the
 * seconds to wait when it is not.
 */
export function takeAttempt(
  key: string,
  limit: number,
  windowMs: number
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const now = Date.now();
  // Drop expired entries now and then so the map can't grow without bound.
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }
  if (bucket.count >= limit) {
    return { allowed: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  bucket.count++;
  return { allowed: true };
}

/** Limits per route: attempts allowed per IP in each 15-minute window. */
export const AUTH_LIMITS = {
  login: 10,
  register: 5,
  'forgot-password': 5,
  'reset-password': 10,
  // Looking up an invite link on the sign-up page.
  invite: 20,
} as const;

const WINDOW_MS = 15 * 60 * 1000;

const ATTEMPTS_SQL = `
  CREATE TABLE IF NOT EXISTS auth_attempts (
    id BIGSERIAL PRIMARY KEY,
    key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS auth_attempts_key_idx ON auth_attempts (key, created_at);
`;

let attemptsReady: Promise<unknown> | null = null;

/** Same as takeAttempt, but counted in the database for every instance. */
async function takeSharedAttempt(
  key: string,
  limit: number,
  windowMs: number
): Promise<{ allowed: true } | { allowed: false; retryAfterSec: number }> {
  attemptsReady ??= pool.query(ATTEMPTS_SQL).catch((err) => {
    attemptsReady = null;
    throw err;
  });
  await attemptsReady;
  const windowSec = Math.round(windowMs / 1000);
  const recent = await pool.query<{ n: string; wait: number | null }>(
    `SELECT COUNT(*) AS n,
            EXTRACT(EPOCH FROM MIN(created_at) + make_interval(secs => $2) - NOW())::float AS wait
       FROM auth_attempts
      WHERE key = $1 AND created_at > NOW() - make_interval(secs => $2)`,
    [key, windowSec]
  );
  if (Number(recent.rows[0]?.n ?? 0) >= limit) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil(recent.rows[0]?.wait ?? windowSec)) };
  }
  await pool.query('INSERT INTO auth_attempts (key) VALUES ($1)', [key]);
  // Now and then, forget attempts older than a day.
  if (Math.random() < 0.02) {
    pool.query("DELETE FROM auth_attempts WHERE created_at < NOW() - INTERVAL '1 day'").catch(() => {});
  }
  return { allowed: true };
}

/** A 429 response when the caller is over the limit for `route`, else null. */
export async function authRateLimit(req: Request, route: keyof typeof AUTH_LIMITS): Promise<Response | null> {
  const key = `${route}:${clientIp(req)}`;
  let result: { allowed: true } | { allowed: false; retryAfterSec: number };
  try {
    result = await takeSharedAttempt(key, AUTH_LIMITS[route], WINDOW_MS);
  } catch (err) {
    console.error('[auth-rate-limit] database count failed, using this instance only:', err);
    result = takeAttempt(key, AUTH_LIMITS[route], WINDOW_MS);
  }
  if (result.allowed) return null;
  return Response.json(
    { error: 'Too many attempts. Please wait a few minutes and try again.' },
    { status: 429, headers: { 'Retry-After': String(result.retryAfterSec) } }
  );
}
