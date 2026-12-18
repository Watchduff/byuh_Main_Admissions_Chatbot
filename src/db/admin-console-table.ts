// Schema for the admin console additions: the activity log, plus the
// `flagged` and `deleted_at` (trash) columns on conversations. Everything is
// additive and idempotent, so it is safe to run against a database that older
// code is still using. Kept apart from src/lib/admin-console.ts so the
// migration script can import it without opening a database pool.
export const ADMIN_CONSOLE_SQL = `
  ALTER TABLE conversations ADD COLUMN IF NOT EXISTS flagged BOOLEAN NOT NULL DEFAULT FALSE;
  ALTER TABLE conversations ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
  ALTER TABLE conversations ADD COLUMN IF NOT EXISTS deleted_by TEXT;
  CREATE INDEX IF NOT EXISTS conversations_deleted_at_idx
    ON conversations (deleted_at) WHERE deleted_at IS NOT NULL;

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
`;
