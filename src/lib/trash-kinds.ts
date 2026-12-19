// What can sit in the admin Trash, and what each kind is called on screen.
// No database access here, so client pages and tests can import it.
//
// Conversations have always been "soft deleted" in place (conversations.deleted_at).
// Everything else an admin deletes is moved into the admin_trash table as a
// snapshot of the deleted row, so it can be put back exactly as it was.

export const TRASH_KINDS = {
  feedback: { label: 'Answer feedback', from: 'Monitoring' },
  review: { label: 'Answer review', from: 'Answer reviews' },
  country: { label: 'Country criteria', from: 'Country criteria' },
  admin: { label: 'Admin account', from: 'Team access' },
  invite: { label: 'Invite link', from: 'Team access' },
} as const;

export type TrashKind = keyof typeof TRASH_KINDS;

/** Every type shown on the Trash page, conversations included. */
export type TrashType = 'conversation' | TrashKind;

export const TRASH_TYPE_LABELS: Record<TrashType, string> = {
  conversation: 'Conversation',
  ...Object.fromEntries(Object.entries(TRASH_KINDS).map(([k, v]) => [k, v.label])),
} as Record<TrashType, string>;

/** Display order for the type filter on the Trash page. */
export const TRASH_TYPE_ORDER: TrashType[] = ['conversation', 'review', 'feedback', 'country', 'admin', 'invite'];

export function isTrashKind(value: unknown): value is TrashKind {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(TRASH_KINDS, value);
}

const IDENT = /^[a-z_][a-z0-9_]*$/;

/**
 * Columns to write back when restoring a snapshot: the ones that are both in
 * the saved row and still in the table, in the table's order. A column added
 * after the item was deleted is left to its default; one removed since is
 * skipped. Anything that isn't a plain identifier is dropped, so the result is
 * safe to quote into SQL.
 */
export function restoreColumns(tableColumns: string[], savedKeys: string[]): string[] {
  const saved = new Set(savedKeys);
  return tableColumns.filter((c) => IDENT.test(c) && saved.has(c));
}

/** Plain-language reason a restore was refused by the database. */
export function restoreConflictMessage(kind: TrashKind, pgCode: string | undefined, label: string): string {
  if (pgCode === '23505') {
    switch (kind) {
      case 'country':
        return `Country criteria for "${label}" already exist. Delete or rename that entry first, then restore this one.`;
      case 'admin':
        return `An account for ${label} already exists, so this one can't be restored.`;
      case 'feedback':
        return 'That answer has been rated again since, so this rating can’t be restored.';
      default:
        return `This ${TRASH_KINDS[kind].label.toLowerCase()} already exists.`;
    }
  }
  if (pgCode === '23503') {
    return kind === 'feedback'
      ? 'The conversation this rating belonged to has been deleted for good, so the rating can’t be restored.'
      : `Something this ${TRASH_KINDS[kind].label.toLowerCase()} depends on has been deleted for good, so it can’t be restored.`;
  }
  return 'Restore failed.';
}
