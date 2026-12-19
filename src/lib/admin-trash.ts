import { pool } from '@/db/index';
import { ensureAdminConsoleSchema, type ActivityTarget } from '@/lib/admin-console';
import { restoreColumns, restoreConflictMessage, TRASH_KINDS, type TrashKind } from '@/lib/trash-kinds';

/**
 * Admin Trash for everything except conversations (those keep their own
 * deleted_at column). Deleting moves a JSON snapshot of the row into
 * admin_trash in the same statement, so nothing is lost if the request dies
 * half way. Restoring writes the row back with its original id.
 *
 * The snapshot can hold sensitive columns (an admin account's password hash),
 * so `data` is never sent to the browser: the Trash page only gets the label.
 */

interface KindSql {
  table: string;
  target: ActivityTarget;
  /** SQL for the line shown on the Trash page; `d` is the deleted row. */
  labelSql: string;
  /** SQL for which chatbot the item came from, or NULL. */
  chatbotSql: string;
}

// Fixed strings only: nothing here comes from a request.
const KIND_SQL: Record<TrashKind, KindSql> = {
  feedback: {
    table: 'message_feedback',
    target: 'feedback',
    labelSql: `CASE WHEN d.rating = 'up' THEN 'Thumbs-up' ELSE 'Thumbs-down' END
               || COALESCE(' — “' || NULLIF(d.comment, '') || '”', '')
               || COALESCE(' on: ' || (SELECT LEFT(m.content, 120) FROM chat_messages m WHERE m.id = d.message_id), '')`,
    chatbotSql: `(SELECT c.chatbot FROM chat_messages m JOIN conversations c ON c.id = m.conversation_id
                   WHERE m.id = d.message_id)`,
  },
  review: {
    table: 'answer_reviews',
    target: 'review',
    labelSql: `COALESCE(NULLIF(d.question_text, ''), d.answer_text)`,
    chatbotSql: `(SELECT c.chatbot FROM conversations c WHERE c.id = d.conversation_id)`,
  },
  country: { table: 'country_criteria', target: 'country', labelSql: 'd.country', chatbotSql: 'NULL' },
  admin: { table: 'users', target: 'user', labelSql: 'd.email', chatbotSql: 'NULL' },
  invite: { table: 'admin_invites', target: 'user', labelSql: 'd.email', chatbotSql: 'NULL' },
};

export function trashActivityTarget(kind: TrashKind): ActivityTarget {
  return KIND_SQL[kind].target;
}

/**
 * Delete one row and keep it in the Trash. `extraWhere` narrows the delete
 * (e.g. only unused invites). Returns the label, or null if nothing matched.
 */
export async function moveToTrash(
  kind: TrashKind,
  id: string | number,
  deletedBy: string,
  extraWhere = ''
): Promise<string | null> {
  await ensureAdminConsoleSchema();
  const k = KIND_SQL[kind];
  const res = await pool.query<{ label: string }>(
    `WITH d AS (DELETE FROM ${k.table} WHERE id = $1 ${extraWhere} RETURNING *)
     INSERT INTO admin_trash (kind, item_id, label, chatbot, data, deleted_by)
     SELECT $2, d.id::text, LEFT(COALESCE(${k.labelSql}, ''), 300), ${k.chatbotSql}, to_jsonb(d), $3 FROM d
     RETURNING label`,
    [id, kind, deletedBy]
  );
  return res.rows[0]?.label ?? null;
}

export interface TrashItemRow {
  id: number;
  kind: TrashKind;
  item_id: string;
  label: string;
  chatbot: string | null;
  deleted_by: string | null;
  deleted_at: string;
}

export async function listTrash(): Promise<TrashItemRow[]> {
  await ensureAdminConsoleSchema();
  const res = await pool.query<TrashItemRow>(
    `SELECT id, kind, item_id, label, chatbot, deleted_by, deleted_at
       FROM admin_trash ORDER BY deleted_at DESC LIMIT 500`
  );
  return res.rows.filter((r) => r.kind in TRASH_KINDS);
}

export type TrashResult =
  | { ok: true; kind: TrashKind; label: string }
  | { ok: false; status: number; error: string };

/** Put a trashed item back where it came from, with its original id. */
export async function restoreFromTrash(trashId: number): Promise<TrashResult> {
  await ensureAdminConsoleSchema();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query<{ kind: TrashKind; label: string; data: Record<string, unknown> }>(
      'SELECT kind, label, data FROM admin_trash WHERE id = $1 FOR UPDATE',
      [trashId]
    );
    const item = found.rows[0];
    if (!item || !(item.kind in KIND_SQL)) {
      await client.query('ROLLBACK');
      return { ok: false, status: 404, error: 'Not in the trash' };
    }
    const k = KIND_SQL[item.kind];
    const data = { ...item.data };

    // A review keeps its links only if the chat it points at still exists
    // (the live table would have set them to NULL when the chat was deleted).
    if (item.kind === 'review') {
      if (data.message_id != null) {
        const m = await client.query('SELECT 1 FROM chat_messages WHERE id = $1', [data.message_id]);
        if (!m.rowCount) data.message_id = null;
      }
      if (data.conversation_id != null) {
        const c = await client.query('SELECT 1 FROM conversations WHERE id = $1', [data.conversation_id]);
        if (!c.rowCount) data.conversation_id = null;
      }
    }

    const colsRes = await client.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = $1 AND is_generated = 'NEVER'
        ORDER BY ordinal_position`,
      [k.table]
    );
    const cols = restoreColumns(colsRes.rows.map((r) => r.column_name), Object.keys(data));
    if (cols.length === 0) {
      await client.query('ROLLBACK');
      return { ok: false, status: 500, error: 'Restore failed.' };
    }
    const list = cols.map((c) => `"${c}"`).join(', ');
    try {
      await client.query(
        `INSERT INTO ${k.table} (${list}) SELECT ${list} FROM jsonb_populate_record(NULL::${k.table}, $1::jsonb)`,
        [JSON.stringify(data)]
      );
    } catch (err) {
      await client.query('ROLLBACK');
      const code = (err as { code?: string }).code;
      if (code === '23505' || code === '23503') {
        return { ok: false, status: 409, error: restoreConflictMessage(item.kind, code, item.label) };
      }
      throw err;
    }
    await client.query('DELETE FROM admin_trash WHERE id = $1', [trashId]);
    await client.query('COMMIT');
    return { ok: true, kind: item.kind, label: item.label };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Remove an item from the Trash for good. */
export async function deleteFromTrash(trashId: number): Promise<TrashResult> {
  await ensureAdminConsoleSchema();
  const res = await pool.query<{ kind: TrashKind; label: string }>(
    'DELETE FROM admin_trash WHERE id = $1 RETURNING kind, label',
    [trashId]
  );
  const row = res.rows[0];
  if (!row) return { ok: false, status: 404, error: 'Not in the trash' };
  return { ok: true, kind: row.kind, label: row.label };
}
