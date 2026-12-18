import { pool } from '@/db/index';
import { NextRequest, NextResponse } from 'next/server';
import { logActivity } from '@/lib/admin-console';
import { requireAdmin } from '@/lib/auth';
import {
  ensureReviewsTable,
  MAX_REVIEW_TEXT,
  REVIEW_COLUMNS,
  reviewToClient,
  type ReviewRow,
} from '@/lib/reviews';

export const runtime = 'nodejs';

// List answer reviews, newest first, optionally filtered by status.
export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureReviewsTable();

  const status = req.nextUrl.searchParams.get('status');
  const params: string[] = [];
  let where = '';
  if (status === 'open' || status === 'resolved') {
    params.push(status);
    where = 'WHERE r.status = $1';
  }

  const [rows, counts] = await Promise.all([
    pool.query<ReviewRow>(
      `SELECT ${REVIEW_COLUMNS}, c.title AS conversation_title
         FROM answer_reviews r
         LEFT JOIN conversations c ON c.id = r.conversation_id
         ${where}
        ORDER BY r.created_at DESC
        LIMIT 200`,
      params
    ),
    pool.query<{ open: string; resolved: string }>(
      `SELECT COUNT(*) FILTER (WHERE status = 'open')     AS open,
              COUNT(*) FILTER (WHERE status = 'resolved') AS resolved
         FROM answer_reviews`
    ),
  ]);

  return NextResponse.json({
    reviews: rows.rows.map(reviewToClient),
    counts: { open: Number(counts.rows[0].open), resolved: Number(counts.rows[0].resolved) },
  });
}

// File a review of one assistant answer.
export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureReviewsTable();

  const body = (await req.json().catch(() => ({}))) as {
    messageId?: number;
    comment?: string;
    correctedAnswer?: string;
  };
  const messageId = Number(body.messageId);
  const comment = body.comment?.trim() ?? '';
  const correctedAnswer = body.correctedAnswer?.trim() || null;

  if (!Number.isInteger(messageId) || messageId <= 0) {
    return NextResponse.json({ error: 'messageId is required' }, { status: 400 });
  }
  if (!comment) {
    return NextResponse.json({ error: 'Please say what is wrong with the answer.' }, { status: 400 });
  }
  if (comment.length > MAX_REVIEW_TEXT || (correctedAnswer?.length ?? 0) > MAX_REVIEW_TEXT) {
    return NextResponse.json({ error: `Keep each field under ${MAX_REVIEW_TEXT} characters.` }, { status: 400 });
  }

  const msg = await pool.query<{ id: number; conversation_id: string; role: string; content: string }>(
    'SELECT id, conversation_id, role, content FROM chat_messages WHERE id = $1',
    [messageId]
  );
  const answer = msg.rows[0];
  if (!answer) {
    return NextResponse.json({ error: 'Message not found' }, { status: 404 });
  }
  if (answer.role !== 'assistant') {
    return NextResponse.json({ error: 'Only assistant answers can be reviewed' }, { status: 400 });
  }

  // The student message this answer replied to: the latest one before it.
  const question = await pool.query<{ content: string }>(
    `SELECT content FROM chat_messages
      WHERE conversation_id = $1 AND role = 'user' AND id < $2
      ORDER BY id DESC LIMIT 1`,
    [answer.conversation_id, answer.id]
  );

  const inserted = await pool.query<ReviewRow>(
    `INSERT INTO answer_reviews
       (message_id, conversation_id, question_text, answer_text, comment, corrected_answer, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING ${REVIEW_COLUMNS.replace(/r\./g, '')}`,
    [
      answer.id,
      answer.conversation_id,
      question.rows[0]?.content ?? '',
      answer.content,
      comment,
      correctedAnswer,
      auth.email,
    ]
  );

  await logActivity({
    adminEmail: auth.email,
    action: 'create_review',
    targetType: 'review',
    targetId: inserted.rows[0].id,
    detail: question.rows[0]?.content ?? null,
  });
  return NextResponse.json(reviewToClient(inserted.rows[0]), { status: 201 });
}
