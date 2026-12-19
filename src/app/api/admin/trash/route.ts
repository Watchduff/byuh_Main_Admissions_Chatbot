import { pool } from '@/db/index';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { ensureAdminConsoleSchema } from '@/lib/admin-console';
import { listTrash } from '@/lib/admin-trash';

export const runtime = 'nodejs';

// Everything in the admin Trash, newest first: conversations (restored or
// deleted for good through /api/admin/conversations/[id]) and every other
// deleted item (through /api/admin/trash/[id]). Saved snapshots are never sent.
export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureAdminConsoleSchema();

  const result = await pool.query<{
    id: string;
    title: string;
    created_at: string;
    deleted_at: string;
    deleted_by: string | null;
    flagged: boolean;
    chatbot: string;
    message_count: string;
  }>(
    `SELECT c.id, c.title, c.created_at, c.deleted_at, c.deleted_by, c.flagged, c.chatbot,
            (SELECT COUNT(*) FROM chat_messages m WHERE m.conversation_id = c.id) AS message_count
       FROM conversations c
      WHERE c.deleted_at IS NOT NULL
      ORDER BY c.deleted_at DESC
      LIMIT 500`
  );

  const items = await listTrash();

  return NextResponse.json({
    items: items.map((r) => ({
      id: r.id,
      kind: r.kind,
      label: r.label,
      chatbot: r.chatbot,
      deletedAt: r.deleted_at,
      deletedBy: r.deleted_by,
    })),
    conversations: result.rows.map((r) => ({
      id: r.id,
      title: r.title,
      createdAt: r.created_at,
      deletedAt: r.deleted_at,
      deletedBy: r.deleted_by,
      flagged: r.flagged,
      chatbot: r.chatbot,
      messageCount: Number(r.message_count),
    })),
  });
}
