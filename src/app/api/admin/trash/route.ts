import { pool } from '@/db/index';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { ensureAdminConsoleSchema } from '@/lib/admin-console';

export const runtime = 'nodejs';

// Conversations an admin moved to the trash, newest first. Restoring and
// permanent deletion go through /api/admin/conversations/[id].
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

  return NextResponse.json({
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
