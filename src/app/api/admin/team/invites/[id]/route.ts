import { pool } from '@/db/index';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { logActivity } from '@/lib/admin-console';
import { ensureTeamSchema } from '@/lib/team-access';

export const runtime = 'nodejs';

// Cancel an invite link that has not been used yet.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureTeamSchema();

  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'invalid id' }, { status: 400 });

  const res = await pool.query<{ email: string }>(
    'DELETE FROM admin_invites WHERE id = $1 AND used_at IS NULL RETURNING email',
    [id]
  );
  if (!res.rows[0]) return NextResponse.json({ error: 'not found' }, { status: 404 });
  await logActivity({
    adminEmail: auth.email,
    action: 'cancel_invite',
    targetType: 'user',
    targetId: String(id),
    detail: res.rows[0].email,
  });
  return NextResponse.json({ ok: true });
}
