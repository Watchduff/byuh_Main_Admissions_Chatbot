import { pool } from '@/db/index';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { logActivity } from '@/lib/admin-console';
import { sendEmail } from '@/lib/email';
import { createInvite, ensureTeamSchema, inviteLink } from '@/lib/team-access';
import { INVITE_DAYS, isTeamId, teamLabel } from '@/lib/teams';

export const runtime = 'nodejs';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Team access: everyone who can sign in to the admin panel, and invite links
// that have not been used yet. Every account has full admin rights.
export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureTeamSchema();

  const [users, invites] = await Promise.all([
    pool.query<{ id: string; email: string; team: string | null; created_at: string }>(
      'SELECT id, email, team, created_at FROM users ORDER BY created_at ASC'
    ),
    pool.query<{ id: number; email: string; team: string | null; invited_by: string; expires_at: string; created_at: string }>(
      `SELECT id, email, team, invited_by, expires_at, created_at
         FROM admin_invites
        WHERE used_at IS NULL AND expires_at > NOW()
        ORDER BY created_at DESC`
    ),
  ]);

  return NextResponse.json({
    users: users.rows.map((u) => ({
      id: u.id,
      email: u.email,
      team: u.team,
      teamLabel: teamLabel(u.team),
      createdAt: u.created_at,
      isYou: u.id === auth.id,
    })),
    invites: invites.rows.map((i) => ({
      id: i.id,
      email: i.email,
      team: i.team,
      teamLabel: teamLabel(i.team),
      invitedBy: i.invited_by,
      expiresAt: i.expires_at,
      createdAt: i.created_at,
    })),
  });
}

// Give someone access. If they already have an account, only their team
// changes. Otherwise a one-time sign-up link is made; it is returned so the
// admin can send it, and emailed too when email is set up.
export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureTeamSchema();

  const body = (await req.json().catch(() => ({}))) as { email?: string; team?: string | null };
  const email = body.email?.trim().toLowerCase() ?? '';
  const team = body.team ? body.team : null;
  if (!EMAIL_REGEX.test(email) || email.length > 200) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }
  if (team !== null && !isTeamId(team)) {
    return NextResponse.json({ error: 'Unknown team.' }, { status: 400 });
  }

  const existing = await pool.query<{ id: string }>('SELECT id FROM users WHERE LOWER(email) = $1', [email]);
  if (existing.rows[0]) {
    await pool.query('UPDATE users SET team = $1 WHERE id = $2', [team, existing.rows[0].id]);
    await logActivity({
      adminEmail: auth.email,
      action: 'change_team',
      targetType: 'user',
      targetId: existing.rows[0].id,
      detail: `${email} → ${teamLabel(team)}`,
    });
    return NextResponse.json({ alreadyHasAccount: true, email, teamLabel: teamLabel(team) });
  }

  const token = await createInvite(email, team, auth.email);
  // Prefer the configured public URL, as the password-reset email does.
  const link = inviteLink(process.env.APP_URL || req.nextUrl.origin, token);
  await logActivity({
    adminEmail: auth.email,
    action: 'invite_admin',
    targetType: 'user',
    targetId: email,
    detail: `${email} (${teamLabel(team)})`,
  });
  await sendEmail({
    to: email,
    subject: 'You have been given access to the BYU–Hawaii Assistant admin panel',
    text:
      `${auth.email} gave you access to the BYU–Hawaii Assistant admin panel` +
      `${team ? ` as part of the ${teamLabel(team)}` : ''}.\n\n` +
      `Create your account here (the link works once, for ${INVITE_DAYS} days):\n${link}\n`,
  });

  return NextResponse.json({ alreadyHasAccount: false, email, teamLabel: teamLabel(team), link, expiresInDays: INVITE_DAYS }, { status: 201 });
}
