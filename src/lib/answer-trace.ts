import { pool } from '@/db/index';
import { ANSWER_TRACE_SQL } from '@/db/trace-table';

/**
 * Answer traces: for each bot answer, what the chat route searched for, every
 * piece of context the model was given (with a copy of its text, since pages
 * are re-scraped and change), which ones were shown as sources, and any tools
 * it called. Admin-only; read on /conversations/trace/[messageId].
 *
 * Saving is best effort: a failure is logged and never affects the student's
 * answer.
 */

export type TraceChunk = {
  rank: number;
  url: string;
  title: string;
  source: string;
  distance: number;
  /** Which search found it: the rewritten query, the student's own words, or both. */
  foundBy: ('rewrite' | 'original')[];
  /** Shown to the student as a source link. */
  shown: boolean;
  content: string;
};

export type TraceToolCall = {
  tool: string;
  input: unknown;
  output: unknown;
};

export type AnswerTrace = {
  kind: 'answer' | 'applicant_type_question';
  question: string;
  /** [rewritten query] or [rewritten query, student's own words]. */
  searchQueries: string[];
  chunks: TraceChunk[];
  toolCalls: TraceToolCall[];
  supportEnabled: boolean | null;
  model: string | null;
  durationMs: number | null;
};

let tableReady: Promise<void> | null = null;

export function ensureTraceTable(): Promise<void> {
  if (!tableReady) {
    tableReady = pool
      .query(ANSWER_TRACE_SQL)
      .then(() => undefined)
      .catch((err) => {
        tableReady = null;
        throw err;
      });
  }
  return tableReady;
}

/** Longest tool output kept, in characters of JSON. */
const MAX_TOOL_OUTPUT = 20_000;

function clip(value: unknown): unknown {
  try {
    const json = JSON.stringify(value);
    if (json === undefined || json.length <= MAX_TOOL_OUTPUT) return value;
    return { truncated: true, preview: json.slice(0, MAX_TOOL_OUTPUT) };
  } catch {
    return String(value);
  }
}

export async function saveTrace(messageId: number, trace: AnswerTrace): Promise<void> {
  try {
    await ensureTraceTable();
    await pool.query(
      `INSERT INTO answer_traces
         (message_id, kind, question, search_queries, chunks, tool_calls, support_enabled, model, duration_ms)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (message_id) DO NOTHING`,
      [
        messageId,
        trace.kind,
        trace.question,
        JSON.stringify(trace.searchQueries),
        JSON.stringify(trace.chunks),
        JSON.stringify(trace.toolCalls.map((t) => ({ ...t, output: clip(t.output) }))),
        trace.supportEnabled,
        trace.model,
        trace.durationMs,
      ]
    );
  } catch (err) {
    console.error('Failed to save answer trace:', err);
  }
}

/**
 * Builds the chunk list for a trace from the merged search results.
 * `rewriteIds` / `originalIds` are the chunk ids each search returned;
 * `shownIds` are the chunks that became the source links the student saw.
 */
export function traceChunks(
  rows: { id: number; url: string; title: string; source: string; content: string; raw_distance: number }[],
  rewriteIds: Set<number>,
  originalIds: Set<number>,
  shownIds: Set<number>
): TraceChunk[] {
  return rows.map((r, i) => {
    const shown = shownIds.has(r.id);
    const foundBy: TraceChunk['foundBy'] = [];
    if (rewriteIds.has(r.id)) foundBy.push('rewrite');
    if (originalIds.has(r.id)) foundBy.push('original');
    return {
      rank: i + 1,
      url: r.url,
      title: r.title,
      source: r.source,
      distance: Math.round(r.raw_distance * 1000) / 1000,
      foundBy,
      shown,
      content: r.content,
    };
  });
}
