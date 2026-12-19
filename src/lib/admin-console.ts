import { pool } from '@/db/index';
import { ADMIN_CONSOLE_SQL } from '@/db/admin-console-table';

/**
 * Shared pieces of the admin console: the schema guard and the activity log.
 *
 * Every admin write action calls `logActivity` after it succeeds, so the
 * Activity log page shows who did what and when. Logging is best effort: a
 * failure to write the log is reported to the server console and never undoes
 * or blocks the action itself.
 */

let schemaReady: Promise<void> | null = null;

/**
 * Adds the activity-log table and the conversation flag/trash columns on first
 * use, so the console works even if `pnpm db:migrate` has not been re-run.
 */
export function ensureAdminConsoleSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = pool
      .query(ADMIN_CONSOLE_SQL)
      .then(() => undefined)
      .catch((err) => {
        schemaReady = null;
        throw err;
      });
  }
  return schemaReady;
}

export const ACTIVITY_ACTIONS = {
  flag_conversation: 'Flagged a conversation',
  unflag_conversation: 'Removed a conversation flag',
  trash_conversation: 'Moved a conversation to trash',
  restore_conversation: 'Restored a conversation from trash',
  delete_conversation_forever: 'Permanently deleted a conversation',
  answer_support_request: 'Answered a support request',
  create_review: 'Filed an answer review',
  resolve_review: 'Resolved an answer review',
  reopen_review: 'Reopened an answer review',
  delete_review: 'Deleted an answer review',
  create_ticket: 'Filed a support ticket',
  close_ticket: 'Closed a support ticket',
  change_setting: 'Changed a setting',
  start_scrape: 'Started a scrape',
  create_country: 'Added country criteria',
  update_country: 'Edited country criteria',
  delete_country: 'Deleted country criteria',
  delete_feedback: 'Deleted answer feedback',
  create_account: 'Created an admin account',
  invite_admin: 'Invited someone to the admin panel',
  cancel_invite: 'Cancelled an admin invite',
  remove_admin: "Removed someone's admin access",
  restore_from_trash: 'Restored an item from trash',
  delete_from_trash: 'Permanently deleted an item from trash',
} as const;

export type ActivityAction = keyof typeof ACTIVITY_ACTIONS;

export type ActivityTarget =
  | 'conversation'
  | 'support_request'
  | 'review'
  | 'ticket'
  | 'setting'
  | 'scrape'
  | 'country'
  | 'feedback'
  | 'user';

/** Longest detail string stored, in characters. */
const MAX_DETAIL = 300;

export async function logActivity(entry: {
  adminEmail: string;
  action: ActivityAction;
  targetType: ActivityTarget;
  targetId?: string | number | null;
  detail?: string | null;
}): Promise<void> {
  try {
    await ensureAdminConsoleSchema();
    const detail = entry.detail?.trim().slice(0, MAX_DETAIL) || null;
    await pool.query(
      `INSERT INTO admin_activity_log (admin_email, action, target_type, target_id, detail)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        entry.adminEmail,
        entry.action,
        entry.targetType,
        entry.targetId === undefined || entry.targetId === null ? null : String(entry.targetId),
        detail,
      ]
    );
  } catch (err) {
    console.error('Failed to write admin activity log:', err);
  }
}

/** Escapes one value for a CSV cell. */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = value instanceof Date ? value.toISOString() : String(value);
  // Neutralise spreadsheet formula injection for cells that start with = + - @.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Builds a CSV download response. */
export function csvResponse(filename: string, header: string[], rows: unknown[][]): Response {
  const body = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  return new Response('﻿' + body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
