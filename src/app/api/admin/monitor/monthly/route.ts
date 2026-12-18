import { pool } from '@/db/index';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { csvResponse } from '@/lib/admin-console';

export const runtime = 'nodejs';

// Month-by-month totals for one calendar year (Hawaii time), for the
// Monitoring page's "Monthly" view. `?year=2026` picks the year (default: the
// current one); `?format=csv` downloads the same table.
const TZ = 'Pacific/Honolulu';

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const sp = req.nextUrl.searchParams;
  const client = await pool.connect();
  try {
    const yearsRes = await client.query<{ y: number; current: number }>(
      `SELECT DISTINCT EXTRACT(YEAR FROM created_at AT TIME ZONE '${TZ}')::int AS y,
              EXTRACT(YEAR FROM NOW() AT TIME ZONE '${TZ}')::int AS current
         FROM chat_messages
        ORDER BY y DESC`
    );
    const currentYear =
      yearsRes.rows[0]?.current ??
      Number(new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric' }).format(new Date()));
    const years = Array.from(new Set([currentYear, ...yearsRes.rows.map((r) => r.y)])).sort((a, b) => b - a);

    const yearRaw = Number(sp.get('year'));
    const year = Number.isInteger(yearRaw) && yearRaw >= 2000 && yearRaw <= 2100 ? yearRaw : currentYear;

    // Each month's [start, end) in Hawaii time, as timestamptz values.
    const result = await client.query<{
      month: number;
      conversations: string;
      questions: string;
      escalations: string;
      thumbs_up: string;
      thumbs_down: string;
    }>(
      `WITH months AS (
         SELECT m AS month,
                (make_date($1::int, m, 1)::timestamp AT TIME ZONE '${TZ}') AS start_at,
                ((make_date($1::int, m, 1) + INTERVAL '1 month')::timestamp AT TIME ZONE '${TZ}') AS end_at
           FROM generate_series(1, 12) AS m
       )
       SELECT mo.month,
              (SELECT COUNT(DISTINCT cm.conversation_id) FROM chat_messages cm
                WHERE cm.created_at >= mo.start_at AND cm.created_at < mo.end_at) AS conversations,
              (SELECT COUNT(*) FROM chat_messages cm
                WHERE cm.role = 'user' AND cm.created_at >= mo.start_at AND cm.created_at < mo.end_at) AS questions,
              (SELECT COUNT(*) FROM human_help_requests h
                WHERE h.created_at >= mo.start_at AND h.created_at < mo.end_at) AS escalations,
              (SELECT COUNT(*) FROM message_feedback f
                WHERE f.rating = 'up' AND f.created_at >= mo.start_at AND f.created_at < mo.end_at) AS thumbs_up,
              (SELECT COUNT(*) FROM message_feedback f
                WHERE f.rating = 'down' AND f.created_at >= mo.start_at AND f.created_at < mo.end_at) AS thumbs_down
         FROM months mo
        ORDER BY mo.month`,
      [year]
    );

    const months = result.rows.map((r) => ({
      month: r.month,
      conversations: Number(r.conversations),
      questions: Number(r.questions),
      escalations: Number(r.escalations),
      thumbsUp: Number(r.thumbs_up),
      thumbsDown: Number(r.thumbs_down),
    }));

    if (sp.get('format') === 'csv') {
      const name = (m: number) =>
        new Date(Date.UTC(year, m - 1, 1)).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
      return csvResponse(
        `monthly-${year}.csv`,
        ['Month', 'Conversations', 'Questions', 'Escalations', 'Thumbs up', 'Thumbs down'],
        months.map((m) => [`${name(m.month)} ${year}`, m.conversations, m.questions, m.escalations, m.thumbsUp, m.thumbsDown])
      );
    }

    return NextResponse.json({ year, years, months });
  } finally {
    client.release();
  }
}
