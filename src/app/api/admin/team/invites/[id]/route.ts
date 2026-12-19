import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { logActivity } from '@/lib/admin-console';
import { ensureTeamSchema } from '@/lib/team-access';
import { moveToTrash } from '@/lib/admin-trash';

export const runtime = 'nodejs';

// Cancel an invite link that has not been used yet. It moves to the Trash;
// restoring it makes the original link work again until it expires.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureTeamSchema();

  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'invalid id' }, { status: 400 });

  const email = await moveToTrash('invite', id, auth.email, 'AND used_at IS NULL');
  if (email === null) return NextResponse.json({ error: 'not found' }, { status: 404 });
  await logActivity({
    adminEmail: auth.email,
    action: 'cancel_invite',
    targetType: 'user',
    targetId: String(id),
    detail: email,
  });
  return NextResponse.json({ ok: true });
}
