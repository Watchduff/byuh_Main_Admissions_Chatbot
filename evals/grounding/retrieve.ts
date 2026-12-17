/**
 * Retrieval + answer generation for the grounding evals.
 *
 * This mirrors the steps in src/app/api/chat/route.ts (query rewrite → embed
 * → top-15 vector search with ivfflat.probes = 10 → system prompt → model)
 * WITHOUT writing anything to the database: no conversation, no chat_messages
 * rows, so evals never show up in the admin Conversations list.
 *
 * Differences from the live route, on purpose:
 * - Tools (getCountryCriteria, redirectToSupport) are not offered. None of the
 *   eval questions are about a specific country's admission criteria.
 * - supportEnabled is fixed to false so the prompt is the same every run.
 *
 * If the retrieval constants in route.ts change, update them here too.
 */
import { embed, generateText } from 'ai';
import { pool } from '@/db/index';
import { chatModel, embeddingModel } from '@/lib/ai';
import { rewriteForRetrieval } from '@/lib/query-rewrite';
import { shouldAskApplicantType, APPLICANT_TYPE_QUESTION } from '@/lib/applicant-type';
import { buildSystemPrompt } from '@/prompt';

// Keep in sync with src/app/api/chat/route.ts.
const TOP_K = 15;
const MAX_SOURCE_DISTANCE = 0.7;
const MAX_SHOWN_SOURCES = 5;

export interface RetrievedChunk {
  url: string;
  title: string;
  source: string;
  content: string;
  distance: number;
}

export interface Retrieval {
  searchQuery: string;
  chunks: RetrievedChunk[];
  /** The exact context string handed to the model. */
  context: string;
  /** What the UI would show as source chips. */
  shownSources: string[];
}

export async function retrieve(question: string): Promise<Retrieval> {
  const searchQuery = await rewriteForRetrieval([{ role: 'user', text: question }]);
  const { embedding } = await embed({ model: embeddingModel, value: searchQuery });
  const embeddingStr = '[' + embedding.join(',') + ']';

  const client = await pool.connect();
  try {
    await client.query('SET ivfflat.probes = 10');
    const result = await client.query(
      `SELECT content, url, title, source,
              (embedding <=> $1::vector)::float AS raw_distance
         FROM byuh_chunks
         ORDER BY raw_distance ASC
         LIMIT $2`,
      [embeddingStr, TOP_K]
    );
    const chunks: RetrievedChunk[] = result.rows.map(
      (r: { url: string; title: string; source: string; content: string; raw_distance: number }) => ({
        url: r.url,
        title: r.title,
        source: r.source,
        content: r.content,
        distance: r.raw_distance,
      })
    );
    const context = chunks
      .map((r) => `[From: ${r.url} (${r.source})]\n${r.content}`)
      .join('\n\n---\n\n');

    const shownSources: string[] = [];
    for (const c of chunks) {
      if (c.distance > MAX_SOURCE_DISTANCE || shownSources.includes(c.url)) continue;
      shownSources.push(c.url);
    }
    shownSources.length = Math.min(shownSources.length, MAX_SHOWN_SOURCES);

    return { searchQuery, chunks, context, shownSources };
  } finally {
    client.release();
  }
}

export interface EvalAnswer {
  text: string;
  /** True when the deterministic applicant-type gate answered instead of the model. */
  gated: boolean;
}

export async function answer(question: string, retrieval: Retrieval): Promise<EvalAnswer> {
  if (shouldAskApplicantType([{ role: 'user', text: question }])) {
    return { text: APPLICANT_TYPE_QUESTION, gated: true };
  }
  const { text } = await generateText({
    model: chatModel,
    system: buildSystemPrompt({ supportEnabled: false, context: retrieval.context }),
    messages: [{ role: 'user', content: question }],
  });
  return { text, gated: false };
}

export async function closeEvalDb(): Promise<void> {
  await pool.end();
}
