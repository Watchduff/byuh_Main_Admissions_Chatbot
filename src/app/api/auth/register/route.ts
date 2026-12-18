import { NextResponse } from 'next/server';
import { authRateLimit } from '@/lib/auth-rate-limit';
import { pool } from '@/db/index';
import { createSession, hashPassword, timingSafeStringEqual } from '@/lib/auth';
import { ensureTeamSchema, hashInviteToken } from '@/lib/team-access';
import { logActivity } from '@/lib/admin-console';

export const runtime = 'nodejs';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

const BAD_INVITE =
  'This invite link is not valid. It may have been used already or have expired. Ask an admin for a new one.';

// Create an admin account. Either with the shared registration key, or with a
// one-time invite link from the Team access page (`inviteToken`).
export async function POST(req: Request) {
  const limited = await authRateLimit(req, 'register');
  if (limited) return limited;

  const body = (await req.json().catch(() => ({}))) as {
    email?: string;
    password?: string;
    confirmPassword?: string;
    registrationKey?: string;
    inviteToken?: string;
  };

  const email = body.email?.trim().toLowerCase() ?? '';
  const password = body.password ?? '';
  const confirmPassword = body.confirmPassword ?? '';
  const registrationKey = body.registrationKey ?? '';
  const inviteToken = body.inviteToken ?? '';

  if (!email || !password || !confirmPassword || (!registrationKey && !inviteToken)) {
    return NextResponse.json(
      { error: 'All fields are required.' },
      { status: 400 }
    );
  }
  if (!EMAIL_REGEX.test(email)) {
    return NextResponse.json(
      { error: 'Please enter a valid email address.' },
      { status: 400 }
    );
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` },
      { status: 400 }
    );
  }
  if (password !== confirmPassword) {
    return NextResponse.json(
      { error: 'Passwords do not match.' },
      { status: 400 }
    );
  }

  if (inviteToken) return registerWithInvite(email, password, inviteToken);

  const expected = process.env.REGISTRATION_KEY;
  if (!expected) {
    return NextResponse.json(
      { error: 'Registration is currently disabled. Contact the administrator.' },
      { status: 503 }
    );
  }
  if (!timingSafeStringEqual(registrationKey, expected)) {
    return NextResponse.json(
      { error: 'Invalid registration key.' },
      { status: 403 }
    );
  }

  const passwordHash = await hashPassword(password);

  try {
    const result = await pool.query<{ id: string; email: string; role: string }>(
      `INSERT INTO users (email, password_hash, role)
       VALUES ($1, $2, 'admin')
       RETURNING id, email, role`,
      [email, passwordHash]
    );
    const user = result.rows[0];
    await createSession(user.id);
    // New admin accounts show up in the Activity log, so a sign-up with a
    // leaked registration key can't go unnoticed.
    await logActivity({
      adminEmail: user.email,
      action: 'create_account',
      targetType: 'user',
      targetId: user.id,
      detail: 'Signed up with the registration key',
    });
    return NextResponse.json({ user });
  } catch (err) {
    if (isDuplicate(err)) {
      return NextResponse.json(
        { error: 'An account with that email already exists.' },
        { status: 409 }
      );
    }
    throw err;
  }
}

function isDuplicate(err: unknown): boolean {
  return !!err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === '23505';
}

// The account must use the email the invite was made for. The invite is used
// up in the same transaction as the account is created, so a link works
// exactly once, and a failed sign-up leaves it usable.
async function registerWithInvite(email: string, password: string, token: string) {
  if (token.length > 200) return NextResponse.json({ error: BAD_INVITE }, { status: 403 });
  await ensureTeamSchema();
  const passwordHash = await hashPassword(password);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const invite = await client.query<{ email: string; invited_by: string }>(
      `UPDATE admin_invites SET used_at = NOW()
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
        RETURNING email, invited_by`,
      [hashInviteToken(token)]
    );
    const row = invite.rows[0];
    if (!row) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: BAD_INVITE }, { status: 403 });
    }
    if (row.email.toLowerCase() !== email) {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { error: `This invite is for ${row.email}. Sign up with that email address.` },
        { status: 403 }
      );
    }
    const result = await client.query<{ id: string; email: string; role: string }>(
      `INSERT INTO users (email, password_hash, role)
       VALUES ($1, $2, 'admin')
       RETURNING id, email, role`,
      [email, passwordHash]
    );
    await client.query('COMMIT');
    const user = result.rows[0];
    await createSession(user.id);
    await logActivity({
      adminEmail: user.email,
      action: 'create_account',
      targetType: 'user',
      targetId: user.id,
      detail: `Signed up with an invite from ${row.invited_by}`,
    });
    return NextResponse.json({ user });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (isDuplicate(err)) {
      return NextResponse.json(
        { error: 'An account with that email already exists. Sign in instead.' },
        { status: 409 }
      );
    }
    throw err;
  } finally {
    client.release();
  }
}
