import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { logActivity } from '@/lib/admin-console';
import { moveToTrash } from '@/lib/admin-trash';

export const runtime = 'nodejs';

// Delete one 👍/👎 rating (e.g. a test rating left while trying the bot). The
// rating moves to the Trash; the conversation and its messages stay.
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { id: idRaw } = await params;
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: 'invalid feedback id' }, { status: 400 });
  }

  const label = await moveToTrash('feedback', id, auth.email);
  if (label === null) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
  await logActivity({
    adminEmail: auth.email,
    action: 'delete_feedback',
    targetType: 'feedback',
    targetId: id,
    detail: label,
  });
  return NextResponse.json({ ok: true });
}
