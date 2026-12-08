// Table for admin reviews of bot answers. Kept apart from src/lib/reviews.ts
// so the migration script can import it without opening a database pool.
export const REVIEW_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS answer_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id INTEGER REFERENCES chat_messages(id) ON DELETE SET NULL,
    conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
    question_text TEXT NOT NULL DEFAULT '',
    answer_text TEXT NOT NULL,
    comment TEXT NOT NULL,
    corrected_answer TEXT,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
    created_by TEXT NOT NULL,
    resolved_by TEXT,
    resolved_at TIMESTAMPTZ,
    resolution_note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS answer_reviews_status_idx
    ON answer_reviews (status, created_at DESC);
  CREATE INDEX IF NOT EXISTS answer_reviews_message_idx
    ON answer_reviews (message_id);
`;
