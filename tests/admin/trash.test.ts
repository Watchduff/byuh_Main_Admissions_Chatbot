import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isTrashKind,
  restoreColumns,
  restoreConflictMessage,
  TRASH_KINDS,
  TRASH_TYPE_LABELS,
  TRASH_TYPE_ORDER,
} from '../../src/lib/trash-kinds';

test('every trash type has a label and a place in the filter order', () => {
  for (const kind of Object.keys(TRASH_KINDS)) {
    assert.ok(TRASH_TYPE_LABELS[kind as keyof typeof TRASH_TYPE_LABELS], kind);
    assert.ok(TRASH_TYPE_ORDER.includes(kind as never), kind);
  }
  assert.equal(TRASH_TYPE_LABELS.conversation, 'Conversation');
  assert.equal(new Set(TRASH_TYPE_ORDER).size, TRASH_TYPE_ORDER.length);
});

test('isTrashKind accepts only known kinds', () => {
  assert.ok(isTrashKind('review'));
  assert.ok(isTrashKind('admin'));
  for (const v of ['conversation', 'users', '', null, 5, 'toString', '__proto__']) {
    assert.equal(isTrashKind(v), false, String(v));
  }
});

test('restoreColumns keeps saved columns in table order and drops unsafe names', () => {
  assert.deepEqual(
    restoreColumns(['id', 'email', 'password_hash', 'role', 'team'], ['role', 'email', 'id', 'password_hash']),
    ['id', 'email', 'password_hash', 'role']
  );
  // A column dropped from the table since is skipped; odd identifiers never get through.
  assert.deepEqual(restoreColumns(['id', 'Bad"Col', 'x; DROP'], ['id', 'Bad"Col', 'x; DROP', 'gone']), ['id']);
});

test('restore conflicts get plain-language messages', () => {
  assert.match(restoreConflictMessage('country', '23505', 'Japan'), /Japan.*already exist/);
  assert.match(restoreConflictMessage('admin', '23505', 'a@b.edu'), /a@b\.edu/);
  assert.match(restoreConflictMessage('feedback', '23503', ''), /deleted for good/);
  assert.equal(restoreConflictMessage('review', undefined, ''), 'Restore failed.');
});
