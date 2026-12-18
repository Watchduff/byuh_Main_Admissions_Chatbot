import { pool } from '@/db/index';
import { NextResponse } from 'next/server';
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

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RETURNING = REVIEW_COLUMNS.replace(/r\./g, '');

// Resolve a review (with an optional note on what was done) or reopen it.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureReviewsTable();

  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'invalid review id' }, { status: 400 });
  }
  const body = (await req.json().catch(() => ({}))) as { status?: string; note?: string };
  const note = body.note?.trim() || null;
  if ((note?.length ?? 0) > MAX_REVIEW_TEXT) {
    return NextResponse.json({ error: `Keep the note under ${MAX_REVIEW_TEXT} characters.` }, { status: 400 });
  }

  let result;
  if (body.status === 'resolved') {
    result = await pool.query<ReviewRow>(
      `UPDATE answer_reviews
          SET status = 'resolved', resolved_by = $1, resolved_at = NOW(), resolution_note = $2
        WHERE id = $3
      RETURNING ${RETURNING}`,
      [auth.email, note, id]
    );
  } else if (body.status === 'open') {
    result = await pool.query<ReviewRow>(
      `UPDATE answer_reviews
          SET status = 'open', resolved_by = NULL, resolved_at = NULL, resolution_note = NULL
        WHERE id = $1
      RETURNING ${RETURNING}`,
      [id]
    );
  } else {
    return NextResponse.json({ error: 'status must be "resolved" or "open"' }, { status: 400 });
  }

  if (result.rows.length === 0) {
    return NextResponse.json({ error: 'Review not found' }, { status: 404 });
  }
  await logActivity({
    adminEmail: auth.email,
    action: body.status === 'resolved' ? 'resolve_review' : 'reopen_review',
    targetType: 'review',
    targetId: id,
    detail: result.rows[0].question_text,
  });
  return NextResponse.json(reviewToClient(result.rows[0]));
}

// Delete a review filed by mistake.
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureReviewsTable();

  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'invalid review id' }, { status: 400 });
  }
  const result = await pool.query<{ question_text: string }>(
    'DELETE FROM answer_reviews WHERE id = $1 RETURNING question_text',
    [id]
  );
  if (result.rowCount === 0) {
    return NextResponse.json({ error: 'Review not found' }, { status: 404 });
  }
  await logActivity({
    adminEmail: auth.email,
    action: 'delete_review',
    targetType: 'review',
    targetId: id,
    detail: result.rows[0]?.question_text ?? null,
  });
  return NextResponse.json({ ok: true });
}
