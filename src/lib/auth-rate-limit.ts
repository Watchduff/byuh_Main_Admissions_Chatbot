/**
 * Per-IP attempt limiter for the sign-in, sign-up and password-reset routes,
 * so nobody can guess passwords or registration keys at machine speed.
 *
 * Counts live in memory, which fits this app's single server process. A
 * restart clears them; that is fine for a brake on guessing.
 */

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

/** A 429 response when the caller is over the limit for `route`, else null. */
export function authRateLimit(req: Request, route: keyof typeof AUTH_LIMITS): Response | null {
  const result = takeAttempt(`${route}:${clientIp(req)}`, AUTH_LIMITS[route], WINDOW_MS);
  if (result.allowed) return null;
  return Response.json(
    { error: 'Too many attempts. Please wait a few minutes and try again.' },
    { status: 429, headers: { 'Retry-After': String(result.retryAfterSec) } }
  );
}
