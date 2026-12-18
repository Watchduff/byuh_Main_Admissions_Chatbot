/**
 * Loads Academic Advising's approved answers into the knowledge base.
 *
 *   pnpm ingest:advising-faq                 # data/advising-faq.csv
 *   pnpm ingest:advising-faq path/to/file.csv
 *   pnpm ingest:advising-faq --dry-run       # parse and print, no API or DB calls
 *
 * Replaces every existing advising_faq chunk in one transaction, so re-running
 * it with an updated export (from Ivy: Custom responses → Export) brings the
 * bot in line with the file: edited answers change, deleted ones disappear.
 * Scraped pages are never touched.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { embedMany } from 'ai';
import { eq } from 'drizzle-orm';
import { db, pool } from '../db/index';
import { byuhChunks } from '../db/schema';
import { embeddingModel } from '../lib/ai';
import { ADVISING_FAQ_SOURCE, parseAdvisingFaq } from '../lib/advising-faq';

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const file = resolve(args.find((a) => !a.startsWith('--')) ?? 'data/advising-faq.csv');

  const entries = parseAdvisingFaq(readFileSync(file, 'utf8'));
  console.log(`Parsed ${entries.length} answers from ${file}`);
  if (entries.length === 0) throw new Error('No answers found; refusing to clear the existing ones.');

  if (dryRun) {
    for (const e of entries) console.log(`- [${e.intentId}] ${e.questions[0]}  →  ${e.url}`);
    return;
  }

  const { embeddings } = await embedMany({ model: embeddingModel, values: entries.map((e) => e.content) });

  await db.transaction(async (tx) => {
    await tx.delete(byuhChunks).where(eq(byuhChunks.source, ADVISING_FAQ_SOURCE));
    await tx.insert(byuhChunks).values(
      entries.map((e, i) => ({
        url: e.url,
        title: e.title,
        content: e.content,
        chunkIndex: 0,
        source: ADVISING_FAQ_SOURCE,
        embedding: embeddings[i],
      }))
    );
  });
  console.log(`Saved ${entries.length} Academic Advising answers (source "${ADVISING_FAQ_SOURCE}").`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
