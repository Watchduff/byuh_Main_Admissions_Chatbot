import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVITY_ACTIONS, csvCell, csvResponse } from '@/lib/admin-console';
import { ADMIN_CONSOLE_SQL } from '@/db/admin-console-table';

test('csvCell quotes commas, quotes and line breaks', () => {
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('line1\nline2'), '"line1\nline2"');
});

test('csvCell renders empty values, numbers and dates', () => {
  assert.equal(csvCell(null), '');
  assert.equal(csvCell(undefined), '');
  assert.equal(csvCell(42), '42');
  assert.equal(csvCell(new Date('2026-12-17T00:00:00Z')), '2026-12-17T00:00:00.000Z');
});

test('csvCell stops spreadsheet formulas from running', () => {
  // A student could type "=HYPERLINK(...)" as a question; it must open as text.
  assert.equal(csvCell('=1+1'), "'=1+1");
  assert.equal(csvCell('+SUM(A1)'), "'+SUM(A1)");
  assert.equal(csvCell('-2'), "'-2");
  assert.equal(csvCell('@cmd'), "'@cmd");
  assert.equal(csvCell('=a,b'), `"'=a,b"`);
});

test('csvResponse builds a downloadable CSV', async () => {
  const res = csvResponse('x.csv', ['A', 'B'], [[1, 'two, three'], [null, '=x']]);
  assert.equal(res.headers.get('Content-Type'), 'text/csv; charset=utf-8');
  assert.equal(res.headers.get('Content-Disposition'), 'attachment; filename="x.csv"');
  const bytes = new Uint8Array(await res.arrayBuffer());
  // UTF-8 byte-order mark first, so Excel opens accented names correctly.
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.equal(new TextDecoder().decode(bytes.slice(3)), 'A,B\r\n1,"two, three"\r\n,\'=x');
});

test('every activity action has a distinct label', () => {
  const labels = Object.values(ACTIVITY_ACTIONS);
  assert.equal(new Set(labels).size, labels.length);
});

test('schema changes only add things and can run more than once', () => {
  const sql = ADMIN_CONSOLE_SQL.toUpperCase();
  for (const word of ['DROP ', 'TRUNCATE', 'DELETE ', 'RENAME', 'ALTER COLUMN', 'UPDATE ']) {
    assert.ok(!sql.includes(word), `schema SQL must not contain ${word.trim()}`);
  }
  for (const stmt of sql.split(';').map((s) => s.trim()).filter(Boolean)) {
    assert.match(stmt, /IF NOT EXISTS/, `not idempotent: ${stmt.slice(0, 80)}`);
  }
});
