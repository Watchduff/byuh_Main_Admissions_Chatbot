// Schema for Team access: one-time invite links for new admins. Additive and
// idempotent. Kept apart from src/lib/team-access.ts so the migration script
// can import it without opening a database pool.
//
// (An earlier version also added `users.team` and `admin_invites.team`.
// Nothing uses them now; they are nullable and harmless where they exist.)
export const TEAM_SQL = `
  CREATE TABLE IF NOT EXISTS admin_invites (
    id SERIAL PRIMARY KEY,
    email TEXT NOT NULL,
    -- SHA-256 of the token in the link; the token itself is never stored.
    token_hash TEXT NOT NULL UNIQUE,
    invited_by TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS admin_invites_email_idx ON admin_invites (LOWER(email));
`;
