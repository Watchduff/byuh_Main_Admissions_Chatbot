import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traceChunks } from '@/lib/answer-trace';
import { matchStrength, pageUrl, sourceLabel, SOURCE_DISTANCE_LIMIT } from '@/lib/trace-display';
import { ANSWER_TRACE_SQL } from '@/db/trace-table';

const row = (id: number, d: number, url = `https://x.byuh.edu/${id}`) => ({
  id,
  url,
  title: `T${id}`,
  source: 'registrar',
  content: `text ${id}`,
  raw_distance: d,
});

test('traceChunks ranks rows, records which search found each, and marks shown sources', () => {
  const rows = [row(1, 0.31234), row(2, 0.4), row(3, 0.8)];
  const out = traceChunks(rows, new Set([1, 3]), new Set([1, 2]), new Set([1]));
  assert.deepEqual(
    out.map((c) => [c.rank, c.foundBy, c.shown, c.distance]),
    [
      [1, ['rewrite', 'original'], true, 0.312],
      [2, ['original'], false, 0.4],
      [3, ['rewrite'], false, 0.8],
    ]
  );
  assert.equal(out[0].content, 'text 1');
});

test('match strength bands follow the source-link cut-off', () => {
  assert.equal(matchStrength(0.31).label, 'Strong');
  assert.equal(matchStrength(0.5).label, 'Good');
  assert.equal(matchStrength(SOURCE_DISTANCE_LIMIT).label, 'Fair');
  assert.equal(matchStrength(SOURCE_DISTANCE_LIMIT + 0.01).label, 'Weak');
});

test('labels and page links read naturally', () => {
  assert.equal(sourceLabel('advising_faq'), 'Academic Advising answer');
  assert.equal(sourceLabel('financial_aid'), 'financial aid');
  assert.equal(
    pageUrl('https://registrar.byuh.edu/course-repeat-request#advising-faq-15244389'),
    'https://registrar.byuh.edu/course-repeat-request'
  );
  assert.equal(pageUrl('https://a.byuh.edu/x#section'), 'https://a.byuh.edu/x#section');
});

test('trace table is additive and removed with its message', () => {
  const sql = ANSWER_TRACE_SQL.toUpperCase();
  assert.match(sql, /CREATE TABLE IF NOT EXISTS ANSWER_TRACES/);
  assert.match(sql, /REFERENCES CHAT_MESSAGES\(ID\) ON DELETE CASCADE/);
  for (const word of ['DROP ', 'TRUNCATE', 'DELETE FROM', 'ALTER ']) assert.ok(!sql.includes(word), word);
});
