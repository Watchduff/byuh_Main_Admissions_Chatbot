// Schema for the admin console additions: the activity log, plus the
// `flagged`, `deleted_at` (trash) and `chatbot` columns on conversations, plus the
// admin_trash table for other deleted items. Everything is
// additive and idempotent, so it is safe to run against a database that older
// code is still using. Kept apart from src/lib/admin-console.ts so the
// migration script can import it without opening a database pool.
export const ADMIN_CONSOLE_SQL = `
  ALTER TABLE conversations ADD COLUMN IF NOT EXISTS flagged BOOLEAN NOT NULL DEFAULT FALSE;
  ALTER TABLE conversations ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
  ALTER TABLE conversations ADD COLUMN IF NOT EXISTS deleted_by TEXT;
  CREATE INDEX IF NOT EXISTS conversations_deleted_at_idx
    ON conversations (deleted_at) WHERE deleted_at IS NOT NULL;

  -- Which chatbot site the conversation came from (see src/lib/chatbots.ts).
  -- Conversations saved before this column existed were all Admissions.
  ALTER TABLE conversations ADD COLUMN IF NOT EXISTS chatbot TEXT NOT NULL DEFAULT 'admissions';
  CREATE INDEX IF NOT EXISTS conversations_chatbot_idx ON conversations (chatbot);

  CREATE TABLE IF NOT EXISTS admin_activity_log (
    id SERIAL PRIMARY KEY,
    admin_email TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT,
    detail TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS admin_activity_log_created_idx
    ON admin_activity_log (created_at DESC);

  -- Trash for everything else an admin deletes (feedback, reviews, country
  -- criteria, admin accounts, invites): a snapshot of the deleted row so it can
  -- be restored. See src/lib/admin-trash.ts.
  CREATE TABLE IF NOT EXISTS admin_trash (
    id SERIAL PRIMARY KEY,
    kind TEXT NOT NULL,
    item_id TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    chatbot TEXT,
    data JSONB NOT NULL,
    deleted_by TEXT,
    deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS admin_trash_deleted_idx ON admin_trash (deleted_at DESC);
`;
