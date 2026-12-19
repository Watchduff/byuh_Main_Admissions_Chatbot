import { pool } from '@/db/index';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { csvResponse, ensureAdminConsoleSchema } from '@/lib/admin-console';
import { chatbotFilter } from '@/lib/chatbot-filter';
import { chatbotLabel } from '@/lib/chatbots';

export const runtime = 'nodejs';

const EXPORT_LIMIT = 5000;

// CSV download of 👍/👎 answer feedback, with the question and answer each
// rating was about. `?days=` uses the same windows as the Monitoring page
// (1, 7, 30, or 0 for all time; anything else means 7). `?chatbot=<id>`
// limits it to one chatbot.
export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const daysRaw = Number(req.nextUrl.searchParams.get('days'));
  const days = [1, 7, 30, 0].includes(daysRaw) ? daysRaw : 7;
  // Integer-only interval, inlined safely (never user-controlled text).
  const where = days === 0 ? 'TRUE' : `mf.created_at >= NOW() - INTERVAL '${days} days'`;
  await ensureAdminConsoleSchema();
  const { chatbot, params, inChatbot } = chatbotFilter(req.nextUrl.searchParams.get('chatbot'));

  const result = await pool.query<{
    created_at: string;
    rating: string;
    comment: string | null;
    conversation_id: string;
    question: string | null;
    answer: string;
    chatbot: string;
  }>(
    `SELECT mf.created_at, mf.rating, mf.comment, a.conversation_id, a.content AS answer,
            (SELECT c.chatbot FROM conversations c WHERE c.id = a.conversation_id) AS chatbot,
            (SELECT u.content FROM chat_messages u
               WHERE u.conversation_id = a.conversation_id
                 AND u.role = 'user' AND u.id < a.id
               ORDER BY u.id DESC LIMIT 1) AS question
       FROM message_feedback mf
       JOIN chat_messages a ON a.id = mf.message_id
      WHERE ${where} AND ${inChatbot('a.conversation_id')}
      ORDER BY mf.created_at DESC
      LIMIT ${EXPORT_LIMIT}`,
    params
  );

  const window = days === 0 ? 'all-time' : `last-${days}-days`;
  return csvResponse(
    `feedback-${chatbot ? `${chatbot}-` : ''}${window}-${new Date().toISOString().slice(0, 10)}.csv`,
    ['When', 'Chatbot', 'Rating', 'Comment', 'Question', 'Answer', 'Conversation ID'],
    result.rows.map((r) => [
      r.created_at,
      r.chatbot ? chatbotLabel(r.chatbot) : '',
      r.rating === 'up' ? 'Helpful' : 'Not helpful',
      r.comment,
      r.question,
      r.answer,
      r.conversation_id,
    ])
  );
}
