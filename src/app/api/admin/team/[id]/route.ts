import { pool } from '@/db/index';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { logActivity } from '@/lib/admin-console';
import { ensureTeamSchema } from '@/lib/team-access';
import { isTeamId, teamLabel } from '@/lib/teams';

export const runtime = 'nodejs';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Params = { params: Promise<{ id: string }> };

// Change which team an admin account is in.
export async function PATCH(req: NextRequest, { params }: Params) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureTeamSchema();

  const { id } = await params;
  if (!UUID_REGEX.test(id)) return NextResponse.json({ error: 'invalid id' }, { status: 400 });
  const body = (await req.json().catch(() => ({}))) as { team?: string | null };
  const team = body.team ? body.team : null;
  if (team !== null && !isTeamId(team)) {
    return NextResponse.json({ error: 'Unknown team.' }, { status: 400 });
  }

  const res = await pool.query<{ email: string }>('UPDATE users SET team = $1 WHERE id = $2 RETURNING email', [team, id]);
  if (!res.rows[0]) return NextResponse.json({ error: 'not found' }, { status: 404 });
  await logActivity({
    adminEmail: auth.email,
    action: 'change_team',
    targetType: 'user',
    targetId: id,
    detail: `${res.rows[0].email} → ${teamLabel(team)}`,
  });
  return NextResponse.json({ ok: true, team, teamLabel: teamLabel(team) });
}

// Remove someone's access: deletes the account and signs it out everywhere.
// You can't remove yourself, so there is always at least one admin left.
export async function DELETE(_req: NextRequest, { params }: Params) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  if (!UUID_REGEX.test(id)) return NextResponse.json({ error: 'invalid id' }, { status: 400 });
  if (id === auth.id) {
    return NextResponse.json({ error: "You can't remove your own access." }, { status: 400 });
  }

  const res = await pool.query<{ email: string }>('DELETE FROM users WHERE id = $1 RETURNING email', [id]);
  if (!res.rows[0]) return NextResponse.json({ error: 'not found' }, { status: 404 });
  await logActivity({
    adminEmail: auth.email,
    action: 'remove_admin',
    targetType: 'user',
    targetId: id,
    detail: res.rows[0].email,
  });
  return NextResponse.json({ ok: true });
}
