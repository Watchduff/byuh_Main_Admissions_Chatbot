import { pool } from '@/db/index';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { logActivity } from '@/lib/admin-console';
import { sendEmail } from '@/lib/email';
import { createInvite, ensureTeamSchema, INVITE_DAYS, inviteLink } from '@/lib/team-access';

export const runtime = 'nodejs';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Team access: everyone who can sign in to the admin panel, and invite links
// that have not been used yet. Every account is a full admin.
export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureTeamSchema();

  const [users, invites] = await Promise.all([
    pool.query<{ id: string; email: string; created_at: string }>(
      'SELECT id, email, created_at FROM users ORDER BY created_at ASC'
    ),
    pool.query<{ id: number; email: string; invited_by: string; expires_at: string; created_at: string }>(
      `SELECT id, email, invited_by, expires_at, created_at
         FROM admin_invites
        WHERE used_at IS NULL AND expires_at > NOW()
        ORDER BY created_at DESC`
    ),
  ]);

  return NextResponse.json({
    users: users.rows.map((u) => ({
      id: u.id,
      email: u.email,
      createdAt: u.created_at,
      isYou: u.id === auth.id,
    })),
    invites: invites.rows.map((i) => ({
      id: i.id,
      email: i.email,
      invitedBy: i.invited_by,
      expiresAt: i.expires_at,
      createdAt: i.created_at,
    })),
  });
}

// Give someone admin access with a one-time sign-up link. The link is
// returned so the admin can send it, and emailed too when email is set up.
export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureTeamSchema();

  const body = (await req.json().catch(() => ({}))) as { email?: string };
  const email = body.email?.trim().toLowerCase() ?? '';
  if (!EMAIL_REGEX.test(email) || email.length > 200) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }

  const existing = await pool.query('SELECT 1 FROM users WHERE LOWER(email) = $1', [email]);
  if (existing.rows.length > 0) {
    return NextResponse.json({ alreadyHasAccount: true, email });
  }

  const token = await createInvite(email, auth.email);
  // Prefer the configured public URL, as the password-reset email does.
  const link = inviteLink(process.env.APP_URL || req.nextUrl.origin, token);
  await logActivity({
    adminEmail: auth.email,
    action: 'invite_admin',
    targetType: 'user',
    targetId: email,
    detail: email,
  });
  await sendEmail({
    to: email,
    subject: 'You have been given access to the BYU–Hawaii Assistant admin panel',
    text:
      `${auth.email} gave you admin access to the BYU–Hawaii Assistant.\n\n` +
      `Create your account here (the link works once, for ${INVITE_DAYS} days):\n${link}\n`,
  });

  return NextResponse.json({ alreadyHasAccount: false, email, link, expiresInDays: INVITE_DAYS }, { status: 201 });
}
