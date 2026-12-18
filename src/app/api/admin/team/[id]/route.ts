import { pool } from '@/db/index';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { logActivity } from '@/lib/admin-console';

export const runtime = 'nodejs';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Remove someone's access: deletes the account and signs it out everywhere.
// You can't remove yourself, so there is always at least one admin left.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
