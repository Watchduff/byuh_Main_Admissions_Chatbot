import { pool } from '@/db/index';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { ensureTraceTable } from '@/lib/answer-trace';

export const runtime = 'nodejs';

// How one bot answer was produced: the answer, the question before it, and
// the saved trace (search queries, context given to the model, tools used).
// Answers from before traces were recorded return `trace: null` plus the
// source links that were saved with the message.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ messageId: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureTraceTable();

  const { messageId: raw } = await params;
  const messageId = Number(raw);
  if (!Number.isInteger(messageId) || messageId <= 0) {
    return NextResponse.json({ error: 'invalid message id' }, { status: 400 });
  }

  const msg = await pool.query<{
    id: number;
    role: string;
    content: string;
    sources: string | null;
    created_at: string;
    conversation_id: string;
    conversation_title: string;
    question: string | null;
  }>(
    `SELECT m.id, m.role, m.content, m.sources, m.created_at, m.conversation_id,
            c.title AS conversation_title,
            (SELECT u.content FROM chat_messages u
              WHERE u.conversation_id = m.conversation_id AND u.role = 'user' AND u.id < m.id
              ORDER BY u.id DESC LIMIT 1) AS question
       FROM chat_messages m
       JOIN conversations c ON c.id = m.conversation_id
      WHERE m.id = $1`,
    [messageId]
  );
  const m = msg.rows[0];
  if (!m || m.role !== 'assistant') {
    return NextResponse.json({ error: 'answer not found' }, { status: 404 });
  }

  const t = await pool.query<{
    kind: string;
    question: string;
    search_queries: string[];
    chunks: unknown[];
    tool_calls: unknown[];
    support_enabled: boolean | null;
    model: string | null;
    duration_ms: number | null;
    created_at: string;
  }>('SELECT * FROM answer_traces WHERE message_id = $1', [messageId]);
  const trace = t.rows[0];

  let savedSources: Array<{ url: string; title: string }> = [];
  try {
    savedSources = m.sources ? JSON.parse(m.sources) : [];
  } catch {
    /* ignore malformed JSON */
  }

  return NextResponse.json({
    messageId: m.id,
    conversationId: m.conversation_id,
    conversationTitle: m.conversation_title,
    question: m.question,
    answer: m.content,
    answeredAt: m.created_at,
    savedSources,
    trace: trace
      ? {
          kind: trace.kind,
          question: trace.question,
          searchQueries: trace.search_queries,
          chunks: trace.chunks,
          toolCalls: trace.tool_calls,
          supportEnabled: trace.support_enabled,
          model: trace.model,
          durationMs: trace.duration_ms,
        }
      : null,
  });
}
