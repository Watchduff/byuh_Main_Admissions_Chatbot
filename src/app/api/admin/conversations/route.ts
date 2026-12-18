import { pool } from '@/db/index';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { ensureReviewsTable } from '@/lib/reviews';
import { csvResponse, ensureAdminConsoleSchema } from '@/lib/admin-console';
import { chatbotCategories, chatbotLabel, isChatbotId } from '@/lib/chatbots';

export const runtime = 'nodejs';

/** Most rows a CSV export returns. */
const EXPORT_LIMIT = 5000;

// Read-only list of visitor conversations for the admin conversation viewer.
// Each row carries a message count, last-activity timestamp, and the 👍/👎
// tallies so staff can spot the conversations worth reading. Empty
// conversations (created but never messaged) and conversations in the trash
// are hidden. `?chatbot=<id>` keeps one chatbot's conversations (see
// src/lib/chatbots.ts); `?flagged=1` keeps only flagged ones; `?format=csv`
// returns every matching conversation (up to EXPORT_LIMIT) as a CSV download.
// The JSON reply also counts conversations per chatbot for the category tabs.
export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await Promise.all([ensureReviewsTable(), ensureAdminConsoleSchema()]);

  const q = req.nextUrl.searchParams.get('q')?.trim();
  const flaggedOnly = req.nextUrl.searchParams.get('flagged') === '1';
  const chatbotParam = req.nextUrl.searchParams.get('chatbot');
  const chatbot = isChatbotId(chatbotParam) ? chatbotParam : null;
  const asCsv = req.nextUrl.searchParams.get('format') === 'csv';

  // Pagination: 1-based page index with a bounded page size so the list stays
  // responsive even as the conversation history grows.
  const DEFAULT_PAGE_SIZE = 10;
  const MAX_PAGE_SIZE = 10;
  const page = Math.max(1, Number(req.nextUrl.searchParams.get('page')) || 1);
  const pageSizeRaw = Number(req.nextUrl.searchParams.get('pageSize')) || DEFAULT_PAGE_SIZE;
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, pageSizeRaw));
  const offset = (page - 1) * pageSize;

  const client = await pool.connect();
  try {
    const filterParams: string[] = [];
    const conditions = ['c.deleted_at IS NULL'];
    if (q) {
      filterParams.push(`%${q}%`);
      conditions.push(`c.title ILIKE $${filterParams.length}`);
    }
    if (flaggedOnly) conditions.push('c.flagged');
    // Same filters without the chatbot one, for the per-chatbot counts.
    const whereAllChatbots = `WHERE ${conditions.join(' AND ')}`;
    const allChatbotsParams = [...filterParams];
    if (chatbot) {
      filterParams.push(chatbot);
      conditions.push(`c.chatbot = $${filterParams.length}`);
    }
    const where = `WHERE ${conditions.join(' AND ')}`;

    if (asCsv) {
      const rows = await client.query(
        `SELECT c.id, c.title, c.created_at, c.flagged, c.chatbot,
                COUNT(m.id)                                  AS message_count,
                COUNT(m.id) FILTER (WHERE m.role = 'user')   AS questions,
                MAX(m.created_at)                            AS last_message_at,
                COUNT(*) FILTER (WHERE mf.rating = 'up')     AS thumbs_up,
                COUNT(*) FILTER (WHERE mf.rating = 'down')   AS thumbs_down,
                (SELECT COUNT(*) FROM answer_reviews ar
                  WHERE ar.conversation_id = c.id AND ar.status = 'open') AS open_reviews
           FROM conversations c
           JOIN chat_messages m ON m.conversation_id = c.id
           LEFT JOIN message_feedback mf ON mf.message_id = m.id
           ${where}
           GROUP BY c.id
           ORDER BY MAX(m.created_at) DESC
           LIMIT ${EXPORT_LIMIT}`,
        filterParams
      );
      const today = new Date().toISOString().slice(0, 10);
      return csvResponse(
        `conversations-${chatbot ? `${chatbot}-` : ''}${today}.csv`,
        ['Conversation ID', 'Chatbot', 'Title', 'Started', 'Last message', 'Messages', 'Questions', 'Thumbs up', 'Thumbs down', 'Open reviews', 'Flagged'],
        rows.rows.map((r) => [
          r.id, chatbotLabel(r.chatbot), r.title, r.created_at, r.last_message_at, r.message_count, r.questions,
          r.thumbs_up, r.thumbs_down, r.open_reviews, r.flagged ? 'yes' : 'no',
        ])
      );
    }

    // Total number of non-empty conversations matching the current filter,
    // used to drive the page count on the client.
    const countResult = await client.query(
      `SELECT COUNT(*) AS total
         FROM (
           SELECT c.id
             FROM conversations c
             JOIN chat_messages m ON m.conversation_id = c.id
             ${where}
             GROUP BY c.id
         ) AS sub`,
      filterParams
    );
    const total = Number(countResult.rows[0]?.total ?? 0);

    const perChatbot = await client.query<{ chatbot: string; total: string }>(
      `SELECT c.chatbot, COUNT(DISTINCT c.id) AS total
         FROM conversations c
         JOIN chat_messages m ON m.conversation_id = c.id
         ${whereAllChatbots}
         GROUP BY c.chatbot`,
      allChatbotsParams
    );
    const counts = Object.fromEntries(perChatbot.rows.map((r) => [r.chatbot, Number(r.total)]));

    const result = await client.query(
      `SELECT c.id, c.title, c.created_at, c.flagged, c.chatbot,
              COUNT(m.id)                              AS message_count,
              MAX(m.created_at)                        AS last_message_at,
              COUNT(*) FILTER (WHERE mf.rating = 'up')   AS thumbs_up,
              COUNT(*) FILTER (WHERE mf.rating = 'down') AS thumbs_down,
              (SELECT COUNT(*) FROM answer_reviews ar
                WHERE ar.conversation_id = c.id AND ar.status = 'open') AS open_reviews
         FROM conversations c
         JOIN chat_messages m ON m.conversation_id = c.id
         LEFT JOIN message_feedback mf ON mf.message_id = m.id
         ${where}
         GROUP BY c.id
         ORDER BY MAX(m.created_at) DESC
         LIMIT $${filterParams.length + 1} OFFSET $${filterParams.length + 2}`,
      [...filterParams, pageSize, offset]
    );

    const conversations = result.rows.map((r: {
      id: string;
      title: string;
      created_at: string;
      message_count: string;
      last_message_at: string;
      thumbs_up: string;
      thumbs_down: string;
      open_reviews: string;
      flagged: boolean;
      chatbot: string;
    }) => ({
      id: r.id,
      title: r.title,
      createdAt: r.created_at,
      lastMessageAt: r.last_message_at,
      messageCount: Number(r.message_count),
      thumbsUp: Number(r.thumbs_up),
      thumbsDown: Number(r.thumbs_down),
      openReviews: Number(r.open_reviews),
      flagged: r.flagged,
      chatbot: r.chatbot,
    }));

    return NextResponse.json({
      conversations,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      chatbots: chatbotCategories(counts),
    });
  } finally {
    client.release();
  }
}
