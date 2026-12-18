import { pool } from '@/db/index';
import { getOrCreateSessionId } from '@/lib/session';
import { NextResponse } from 'next/server';
import { ensureAdminConsoleSchema } from '@/lib/admin-console';
import { currentChatbot } from '@/lib/chatbots';

export const runtime = 'nodejs';

// List this session's conversations on this chatbot, except any an admin
// moved to the trash.
export async function GET() {
  const sessionId = await getOrCreateSessionId();
  await ensureAdminConsoleSchema();

  const client = await pool.connect();
  try {
    const result = await client.query(
      'SELECT id, title, created_at FROM conversations WHERE session_id = $1 AND chatbot = $2 AND deleted_at IS NULL ORDER BY created_at DESC',
      [sessionId, currentChatbot()]
    );
    return NextResponse.json(result.rows);
  } finally {
    client.release();
  }
}

// Create a new conversation, tagged with the chatbot this site is.
export async function POST() {
  const sessionId = await getOrCreateSessionId();
  await ensureAdminConsoleSchema();

  const client = await pool.connect();
  try {
    const result = await client.query(
      "INSERT INTO conversations (session_id, chatbot) VALUES ($1, $2) RETURNING id, title, created_at",
      [sessionId, currentChatbot()]
    );
    return NextResponse.json(result.rows[0]);
  } finally {
    client.release();
  }
}
