import { pool } from '@/db/index';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { ACTIVITY_ACTIONS, ensureAdminConsoleSchema } from '@/lib/admin-console';
import { countTopics } from '@/lib/admin-topics';
import { ensureReviewsTable } from '@/lib/reviews';
import { chatbotLabel, isChatbotId } from '@/lib/chatbots';

export const runtime = 'nodejs';

// At-a-glance numbers for the admin Overview page. Days and months are in
// Hawaii time. Read-only. `?chatbot=<id>` limits every figure except the
// admin activity list to one chatbot's conversations (src/lib/chatbots.ts).
const TZ = 'Pacific/Honolulu';

/**
 * Minutes of staff time one conversation is assumed to save when the bot
 * handles it without a hand-off to a person. A planning estimate, shown on the
 * page next to the figure it produces.
 */
const MINUTES_PER_CONVERSATION = 15;

/** Most opening questions read for the "Top topics" card. */
const TOPIC_SAMPLE = 2000;

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await Promise.all([ensureAdminConsoleSchema(), ensureReviewsTable()]);

  const chatbotParam = req.nextUrl.searchParams.get('chatbot');
  const chatbot = isChatbotId(chatbotParam) ? chatbotParam : null;
  // Every query below that takes `params` uses $1 when a chatbot is chosen.
  const params = chatbot ? [chatbot] : [];
  /** SQL condition: the conversation in `column` belongs to the chosen chatbot. */
  const inChatbot = (column: string) =>
    chatbot ? `${column} IN (SELECT id FROM conversations WHERE chatbot = $1)` : 'TRUE';

  // Start of today, yesterday and this month in Hawaii, as timestamptz.
  const bounds = `
    (date_trunc('day', NOW() AT TIME ZONE '${TZ}') AT TIME ZONE '${TZ}') AS today_start,
    ((date_trunc('day', NOW() AT TIME ZONE '${TZ}') - INTERVAL '1 day') AT TIME ZONE '${TZ}') AS yesterday_start,
    (date_trunc('month', NOW() AT TIME ZONE '${TZ}') AT TIME ZONE '${TZ}') AS month_start`;

  const client = await pool.connect();
  try {
    const [volume, month, queues, topics, activity] = await Promise.all([
      client.query<{ total: string; today: string; yesterday: string }>(
        `WITH b AS (SELECT ${bounds}),
              firsts AS (
                SELECT cm.conversation_id, MIN(cm.created_at) AS started_at
                  FROM chat_messages cm
                 WHERE ${inChatbot('cm.conversation_id')}
                 GROUP BY cm.conversation_id
              )
         SELECT COUNT(*) AS total,
                COUNT(*) FILTER (WHERE f.started_at >= b.today_start) AS today,
                COUNT(*) FILTER (WHERE f.started_at >= b.yesterday_start AND f.started_at < b.today_start) AS yesterday
           FROM firsts f, b`,
        params
      ),
      client.query<{ conversations: string; questions: string; escalated: string }>(
        `WITH b AS (SELECT ${bounds})
         SELECT COUNT(DISTINCT cm.conversation_id) AS conversations,
                COUNT(*) FILTER (WHERE cm.role = 'user') AS questions,
                (SELECT COUNT(DISTINCT h.conversation_id) FROM human_help_requests h, b
                  WHERE h.created_at >= b.month_start
                    AND ${inChatbot('h.conversation_id')}) AS escalated
           FROM chat_messages cm, b
          WHERE cm.created_at >= b.month_start
            AND ${inChatbot('cm.conversation_id')}`,
        params
      ),
      client.query<{ pending_support: string; open_reviews: string; flagged: string; trashed: string }>(
        `SELECT (SELECT COUNT(*) FROM human_help_requests
                  WHERE status = 'pending' AND ${inChatbot('conversation_id')}) AS pending_support,
                (SELECT COUNT(*) FROM answer_reviews
                  WHERE status = 'open' AND ${inChatbot('conversation_id')}) AS open_reviews,
                (SELECT COUNT(*) FROM conversations
                  WHERE flagged AND deleted_at IS NULL AND ${inChatbot('id')}) AS flagged,
                (SELECT COUNT(*) FROM conversations
                  WHERE deleted_at IS NOT NULL AND ${inChatbot('id')}) AS trashed`,
        params
      ),
      // The opening question of each conversation started this month.
      client.query<{ content: string }>(
        `WITH b AS (SELECT ${bounds})
         SELECT DISTINCT ON (cm.conversation_id) cm.content
           FROM chat_messages cm, b
          WHERE cm.role = 'user'
            AND ${inChatbot('cm.conversation_id')}
            AND cm.conversation_id IN (
              SELECT conversation_id FROM chat_messages
               GROUP BY conversation_id
              HAVING MIN(created_at) >= (SELECT month_start FROM b)
            )
          ORDER BY cm.conversation_id, cm.created_at ASC
          LIMIT ${TOPIC_SAMPLE}`,
        params
      ),
      client.query<{
        id: number;
        admin_email: string;
        action: string;
        detail: string | null;
        created_at: string;
      }>(
        `SELECT id, admin_email, action, detail, created_at
           FROM admin_activity_log
          ORDER BY created_at DESC
          LIMIT 6`
      ),
    ]);

    const monthConversations = Number(month.rows[0]?.conversations ?? 0);
    const monthEscalated = Number(month.rows[0]?.escalated ?? 0);
    const handled = Math.max(0, monthConversations - monthEscalated);

    return NextResponse.json({
      chatbot: chatbot ? { id: chatbot, label: chatbotLabel(chatbot) } : null,
      conversations: {
        total: Number(volume.rows[0]?.total ?? 0),
        today: Number(volume.rows[0]?.today ?? 0),
        yesterday: Number(volume.rows[0]?.yesterday ?? 0),
      },
      month: {
        conversations: monthConversations,
        questions: Number(month.rows[0]?.questions ?? 0),
        escalated: monthEscalated,
        handledWithoutStaff: handled,
        staffHoursSaved: Math.round(((handled * MINUTES_PER_CONVERSATION) / 60) * 10) / 10,
        minutesPerConversation: MINUTES_PER_CONVERSATION,
      },
      queues: {
        pendingSupport: Number(queues.rows[0]?.pending_support ?? 0),
        openReviews: Number(queues.rows[0]?.open_reviews ?? 0),
        flagged: Number(queues.rows[0]?.flagged ?? 0),
        trashed: Number(queues.rows[0]?.trashed ?? 0),
      },
      topTopics: countTopics(topics.rows.map((r) => r.content)),
      topicSample: topics.rows.length,
      recentActivity: activity.rows.map((r) => ({
        id: r.id,
        adminEmail: r.admin_email,
        actionLabel: ACTIVITY_ACTIONS[r.action as keyof typeof ACTIVITY_ACTIONS] ?? r.action,
        detail: r.detail,
        createdAt: r.created_at,
      })),
    });
  } finally {
    client.release();
  }
}
