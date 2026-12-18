import { createHash, randomBytes } from 'node:crypto';
import { pool } from '@/db/index';
import { TEAM_SQL } from '@/db/team-table';

// Server side of Team access: one-time invite links that let someone create
// an admin account without the shared registration key, and the list of
// admins told about new support tickets. Every account is a full admin.

/** How long an invite link works. */
export const INVITE_DAYS = 7;

let ready: Promise<unknown> | null = null;

/** Create the invite table if it is missing. */
export function ensureTeamSchema(): Promise<unknown> {
  ready ??= pool.query(TEAM_SQL).catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

export function hashInviteToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function newInviteToken(): string {
  return randomBytes(32).toString('base64url');
}

/** The sign-up link for an invite token. */
export function inviteLink(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/register?invite=${encodeURIComponent(token)}`;
}

/**
 * Create an invite for `email`, replacing any unused invite for the same
 * address. Returns the token, which only appears in the link.
 */
export async function createInvite(email: string, invitedBy: string): Promise<string> {
  await ensureTeamSchema();
  const token = newInviteToken();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM admin_invites WHERE LOWER(email) = $1 AND used_at IS NULL', [email]);
    await client.query(
      `INSERT INTO admin_invites (email, token_hash, invited_by, expires_at)
       VALUES ($1, $2, $3, NOW() + make_interval(days => $4))`,
      [email, hashInviteToken(token), invitedBy, INVITE_DAYS]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  return token;
}

/** The invite a token belongs to, if it is unused and not expired. */
export async function findOpenInvite(token: string): Promise<{ id: number; email: string } | null> {
  if (!token || token.length > 200) return null;
  await ensureTeamSchema();
  const res = await pool.query<{ id: number; email: string }>(
    `SELECT id, email FROM admin_invites
      WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()`,
    [hashInviteToken(token)]
  );
  return res.rows[0] ?? null;
}

/** Emails of every admin, told about new support tickets. Never throws. */
export async function adminEmails(): Promise<string[]> {
  try {
    const res = await pool.query<{ email: string }>("SELECT email FROM users WHERE role = 'admin'");
    return res.rows.map((r) => r.email);
  } catch (err) {
    console.error('[team] could not read the admin list:', err);
    return [];
  }
}
