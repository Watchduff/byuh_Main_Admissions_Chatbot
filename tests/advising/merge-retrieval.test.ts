import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeRetrieval } from '@/lib/merge-retrieval';

const row = (id: number, raw_distance: number) => ({ id, raw_distance });
const ids = (rows: { id: number }[]) => rows.map((r) => r.id);

test("keeps the student's own top result even when the rewrite misses it", () => {
  // The real failure: rewrite results are all Admissions pages (ids 1-15),
  // while the Advising answer (id 99) is #1 for the student's own words.
  const rewritten = Array.from({ length: 15 }, (_, i) => row(i + 1, 0.3 + i * 0.01));
  const original = [row(99, 0.35), row(1, 0.4), row(50, 0.45)];
  const merged = mergeRetrieval(rewritten, original, { limit: 15, reserve: 5 });
  assert.equal(merged.length, 15);
  assert.ok(ids(merged).includes(99));
  assert.ok(ids(merged).includes(50));
});

test('a vague follow-up cannot crowd out the rewrite: only `reserve` slots are taken', () => {
  const rewritten = Array.from({ length: 10 }, (_, i) => row(i + 1, 0.5 + i * 0.01));
  // Student typed "who do I contact?": many generic, closer-scoring results.
  const original = Array.from({ length: 10 }, (_, i) => row(100 + i, 0.2 + i * 0.01));
  const merged = mergeRetrieval(rewritten, original, { limit: 10, reserve: 3 });
  assert.equal(merged.filter((r) => r.id >= 100).length, 3);
  assert.equal(merged.filter((r) => r.id < 100).length, 7);
});

test('rows found by both searches appear once, with the smaller distance', () => {
  const merged = mergeRetrieval([row(1, 0.5), row(2, 0.6)], [row(1, 0.3)], { limit: 5, reserve: 2 });
  assert.deepEqual(merged, [row(1, 0.3), row(2, 0.6)]);
});

test('extra results from the student\'s words fill any spare slots', () => {
  const merged = mergeRetrieval([row(1, 0.5)], [row(2, 0.4), row(3, 0.45), row(4, 0.6)], { limit: 4, reserve: 1 });
  assert.deepEqual(ids(merged), [2, 3, 1, 4]);
});

test('output is sorted nearest first and capped at limit', () => {
  const merged = mergeRetrieval(
    [row(1, 0.9), row(2, 0.1), row(3, 0.5)],
    [row(4, 0.3), row(5, 0.2)],
    { limit: 3, reserve: 1 }
  );
  assert.equal(merged.length, 3);
  assert.deepEqual(ids(merged), [2, 5, 3]);
});
