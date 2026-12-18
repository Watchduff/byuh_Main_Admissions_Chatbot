import { createHash, randomBytes } from 'node:crypto';
import { pool } from '@/db/index';
import { TEAM_SQL } from '@/db/team-table';
import { INVITE_DAYS, TICKET_TEAM } from '@/lib/teams';

// Server side of team access: invite links for new admins, and who to tell
// about new support tickets. See src/lib/teams.ts for the teams themselves.

let ready: Promise<unknown> | null = null;

/** Create the team column and invite table if they are missing. */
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
export async function createInvite(email: string, team: string | null, invitedBy: string): Promise<string> {
  await ensureTeamSchema();
  const token = newInviteToken();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM admin_invites WHERE LOWER(email) = $1 AND used_at IS NULL', [email]);
    await client.query(
      `INSERT INTO admin_invites (email, team, token_hash, invited_by, expires_at)
       VALUES ($1, $2, $3, $4, NOW() + make_interval(days => $5))`,
      [email, team, hashInviteToken(token), invitedBy, INVITE_DAYS]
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
export async function findOpenInvite(token: string): Promise<{ id: number; email: string; team: string | null } | null> {
  if (!token || token.length > 200) return null;
  await ensureTeamSchema();
  const res = await pool.query<{ id: number; email: string; team: string | null }>(
    `SELECT id, email, team FROM admin_invites
      WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()`,
    [hashInviteToken(token)]
  );
  return res.rows[0] ?? null;
}

/** Emails of the team told about new support tickets. Never throws. */
export async function ticketTeamEmails(): Promise<string[]> {
  try {
    await ensureTeamSchema();
    const res = await pool.query<{ email: string }>('SELECT email FROM users WHERE team = $1', [TICKET_TEAM]);
    return res.rows.map((r) => r.email);
  } catch (err) {
    console.error('[team] could not read the IT Office list:', err);
    return [];
  }
}
