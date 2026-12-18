/**
 * Combines two vector searches for one chat turn: one for the rewritten,
 * standalone query (the main search) and one for the student's own words.
 *
 * The rewrite is what makes short follow-ups work ("how much is it?"), but it
 * can also drift: "can I retake a class?" became "Can I retake a class at
 * BYU–Hawaii?", which pulled Admissions pages to the top and pushed Academic
 * Advising's exact answer out of the top 15 (it was #1 for the student's own
 * words). So the student's top `reserve` results are always kept, and the rest
 * of the slots go to the rewrite's results.
 *
 * Rows are matched by `id`; a row found by both keeps its smaller distance.
 * The result is sorted by distance, nearest first, and has at most `limit` rows.
 */
export function mergeRetrieval<T extends { id: number; raw_distance: number }>(
  rewritten: T[],
  original: T[],
  { limit, reserve }: { limit: number; reserve: number }
): T[] {
  const best = new Map<number, T>();
  const keep = (row: T) => {
    const prev = best.get(row.id);
    if (!prev || row.raw_distance < prev.raw_distance) best.set(row.id, row);
  };

  const byDistance = (a: T, b: T) => a.raw_distance - b.raw_distance;
  for (const row of [...original].sort(byDistance).slice(0, reserve)) keep(row);
  for (const row of [...rewritten].sort(byDistance)) {
    if (best.size >= limit && !best.has(row.id)) break;
    keep(row);
  }
  // Rows from the original search beyond the reserved ones only fill gaps.
  for (const row of [...original].sort(byDistance).slice(reserve)) {
    if (best.size >= limit) break;
    keep(row);
  }

  return [...best.values()].sort(byDistance).slice(0, limit);
}
