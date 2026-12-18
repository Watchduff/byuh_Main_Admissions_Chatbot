// Per-answer record of how the chatbot produced it (see src/lib/answer-trace.ts).
// Additive and idempotent. Kept apart from the lib so the migration script can
// import it without opening a database pool. Rows go away with their message
// (and so with their conversation).
export const ANSWER_TRACE_SQL = `
  CREATE TABLE IF NOT EXISTS answer_traces (
    id SERIAL PRIMARY KEY,
    message_id INTEGER NOT NULL UNIQUE REFERENCES chat_messages(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'answer',
    question TEXT NOT NULL DEFAULT '',
    search_queries JSONB NOT NULL DEFAULT '[]',
    chunks JSONB NOT NULL DEFAULT '[]',
    tool_calls JSONB NOT NULL DEFAULT '[]',
    support_enabled BOOLEAN,
    model TEXT,
    duration_ms INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );
`;
