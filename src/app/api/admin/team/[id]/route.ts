import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { logActivity } from '@/lib/admin-console';
import { moveToTrash } from '@/lib/admin-trash';

export const runtime = 'nodejs';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Remove someone's access: the account moves to the Trash (so it can be
// restored) and is signed out everywhere, since its sessions are deleted with it.
// You can't remove yourself, so there is always at least one admin left.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  if (!UUID_REGEX.test(id)) return NextResponse.json({ error: 'invalid id' }, { status: 400 });
  if (id === auth.id) {
    return NextResponse.json({ error: "You can't remove your own access." }, { status: 400 });
  }

  const email = await moveToTrash('admin', id, auth.email);
  if (email === null) return NextResponse.json({ error: 'not found' }, { status: 404 });
  await logActivity({
    adminEmail: auth.email,
    action: 'remove_admin',
    targetType: 'user',
    targetId: id,
    detail: email,
  });
  return NextResponse.json({ ok: true });
}
