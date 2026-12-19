import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { logActivity } from '@/lib/admin-console';
import { deleteFromTrash, restoreFromTrash, trashActivityTarget, type TrashResult } from '@/lib/admin-trash';
import { TRASH_KINDS } from '@/lib/trash-kinds';

export const runtime = 'nodejs';

// Restore (PATCH { action: 'restore' }) or permanently delete (DELETE) one
// non-conversation item in the admin Trash. Conversations use
// /api/admin/conversations/[id].

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function respond(result: TrashResult, adminEmail: string, action: 'restore_from_trash' | 'delete_from_trash', id: number) {
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  await logActivity({
    adminEmail,
    action,
    targetType: trashActivityTarget(result.kind),
    targetId: id,
    detail: `${TRASH_KINDS[result.kind].label}: ${result.label}`,
  });
  return NextResponse.json({ ok: true, kind: result.kind });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const id = parseId((await params).id);
  if (id === null) return NextResponse.json({ error: 'invalid id' }, { status: 400 });
  const body = (await req.json().catch(() => ({}))) as { action?: unknown };
  if (body.action !== 'restore') {
    return NextResponse.json({ error: 'action must be "restore"' }, { status: 400 });
  }
  return respond(await restoreFromTrash(id), auth.email, 'restore_from_trash', id);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const id = parseId((await params).id);
  if (id === null) return NextResponse.json({ error: 'invalid id' }, { status: 400 });
  return respond(await deleteFromTrash(id), auth.email, 'delete_from_trash', id);
}
