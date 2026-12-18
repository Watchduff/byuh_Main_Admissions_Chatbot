import { pool } from '@/db/index';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { ensureAdminConsoleSchema, logActivity, type ActivityAction } from '@/lib/admin-console';
import { ensureReviewsTable, REVIEW_COLUMNS, reviewToClient, type Review, type ReviewRow } from '@/lib/reviews';

export const runtime = 'nodejs';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Read-only full transcript of one conversation for the admin viewer,
// including each assistant message's saved sources and its 👍/👎 rating +
// comment (if any), plus any admin reviews of it.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  await Promise.all([ensureReviewsTable(), ensureAdminConsoleSchema()]);

  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'invalid conversation id' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const conv = await client.query<{
      id: string;
      title: string;
      created_at: string;
      flagged: boolean;
      chatbot: string;
      deleted_at: string | null;
      deleted_by: string | null;
    }>(
      'SELECT id, title, created_at, flagged, deleted_at, deleted_by, chatbot FROM conversations WHERE id = $1',
      [id]
    );
    if (conv.rows.length === 0) {
      return NextResponse.json({ error: 'not found' }, { status: 404 });
    }

    const rows = await client.query(
      `SELECT m.id, m.role, m.content, m.sources, m.created_at,
              mf.rating, mf.comment
         FROM chat_messages m
         LEFT JOIN message_feedback mf ON mf.message_id = m.id
        WHERE m.conversation_id = $1
        ORDER BY m.created_at ASC`,
      [id]
    );

    const reviewRows = await client.query<ReviewRow>(
      `SELECT ${REVIEW_COLUMNS} FROM answer_reviews r
        WHERE r.conversation_id = $1
        ORDER BY r.created_at ASC`,
      [id]
    );
    const reviewsByMessage = new Map<number, Review[]>();
    for (const r of reviewRows.rows) {
      if (r.message_id === null) continue;
      const list = reviewsByMessage.get(r.message_id) ?? [];
      list.push(reviewToClient(r));
      reviewsByMessage.set(r.message_id, list);
    }

    const messages = rows.rows.map((m: {
      id: number;
      role: string;
      content: string;
      sources: string | null;
      created_at: string;
      rating: string | null;
      comment: string | null;
    }) => {
      let sources: Array<{ url: string; title: string }> = [];
      if (m.sources) {
        try {
          sources = JSON.parse(m.sources);
        } catch { /* ignore malformed JSON */ }
      }
      return {
        id: m.id,
        role: m.role,
        content: m.content,
        createdAt: m.created_at,
        sources,
        feedback: m.rating ? { rating: m.rating, comment: m.comment } : null,
        reviews: reviewsByMessage.get(m.id) ?? [],
      };
    });

    return NextResponse.json({
      id: conv.rows[0].id,
      title: conv.rows[0].title,
      createdAt: conv.rows[0].created_at,
      flagged: conv.rows[0].flagged,
      chatbot: conv.rows[0].chatbot,
      deletedAt: conv.rows[0].deleted_at,
      deletedBy: conv.rows[0].deleted_by,
      messages,
    });
  } finally {
    client.release();
  }
}

const ACTIONS: Record<string, { sql: string; log: ActivityAction }> = {
  flag: { sql: 'UPDATE conversations SET flagged = TRUE WHERE id = $1', log: 'flag_conversation' },
  unflag: { sql: 'UPDATE conversations SET flagged = FALSE WHERE id = $1', log: 'unflag_conversation' },
  trash: {
    sql: 'UPDATE conversations SET deleted_at = NOW(), deleted_by = $2 WHERE id = $1 AND deleted_at IS NULL',
    log: 'trash_conversation',
  },
  restore: {
    sql: 'UPDATE conversations SET deleted_at = NULL, deleted_by = NULL WHERE id = $1 AND deleted_at IS NOT NULL',
    log: 'restore_conversation',
  },
};

// Flag / unflag a conversation, move it to the trash, or restore it.
// Body: { action: 'flag' | 'unflag' | 'trash' | 'restore' }.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureAdminConsoleSchema();

  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'invalid conversation id' }, { status: 400 });
  }
  const body = (await req.json().catch(() => ({}))) as { action?: string };
  const action = body.action ? ACTIONS[body.action] : undefined;
  if (!action) {
    return NextResponse.json({ error: 'action must be flag, unflag, trash or restore' }, { status: 400 });
  }

  const title = await pool.query<{ title: string }>('SELECT title FROM conversations WHERE id = $1', [id]);
  if (title.rows.length === 0) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
  const sqlParams = body.action === 'trash' ? [id, auth.email] : [id];
  const result = await pool.query(action.sql, sqlParams);
  if (result.rowCount === 0 && (body.action === 'trash' || body.action === 'restore')) {
    return NextResponse.json(
      { error: body.action === 'trash' ? 'Already in the trash' : 'Not in the trash' },
      { status: 409 }
    );
  }

  await logActivity({
    adminEmail: auth.email,
    action: action.log,
    targetType: 'conversation',
    targetId: id,
    detail: title.rows[0].title,
  });
  return NextResponse.json({ ok: true });
}

// Permanently delete a conversation and its messages. Only conversations
// already in the trash can be deleted, so nothing is lost by a single click.
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureAdminConsoleSchema();

  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'invalid conversation id' }, { status: 400 });
  }
  const result = await pool.query<{ title: string }>(
    'DELETE FROM conversations WHERE id = $1 AND deleted_at IS NOT NULL RETURNING title',
    [id]
  );
  if (result.rows.length === 0) {
    return NextResponse.json({ error: 'Not found in the trash' }, { status: 404 });
  }

  await logActivity({
    adminEmail: auth.email,
    action: 'delete_conversation_forever',
    targetType: 'conversation',
    targetId: id,
    detail: result.rows[0].title,
  });
  return NextResponse.json({ ok: true });
}
