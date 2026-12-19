import { pool } from '@/db/index';
import { REVIEW_TABLE_SQL } from '@/db/review-table';

/**
 * Answer reviews: an admin flags an assistant answer from /conversations,
 * says what is wrong and (optionally) what the right answer is, and the
 * flag lands on the /reviews list until someone resolves it.
 *
 * Each review keeps its own copy of the student's question and the bot's
 * answer, because visitors can delete their conversations. The links back
 * to the message and conversation are then set to NULL rather than taking
 * the review with them.
 */


let tableReady: Promise<void> | null = null;

/**
 * Creates the table on first use, so the feature works even if
 * `pnpm db:migrate` has not been re-run since it was added.
 */
export function ensureReviewsTable(): Promise<void> {
  if (!tableReady) {
    tableReady = pool
      .query(REVIEW_TABLE_SQL)
      .then(() => undefined)
      .catch((err) => {
        tableReady = null;
        throw err;
      });
  }
  return tableReady;
}

export interface ReviewRow {
  id: string;
  message_id: number | null;
  conversation_id: string | null;
  question_text: string;
  answer_text: string;
  comment: string;
  corrected_answer: string | null;
  status: 'open' | 'resolved';
  created_by: string;
  resolved_by: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
  created_at: string;
  conversation_title?: string | null;
  /** Chatbot the conversation came from (src/lib/chatbots.ts), when joined. */
  chatbot?: string | null;
}

export const REVIEW_COLUMNS = `r.id, r.message_id, r.conversation_id, r.question_text, r.answer_text,
  r.comment, r.corrected_answer, r.status, r.created_by, r.resolved_by,
  r.resolved_at, r.resolution_note, r.created_at`;

export function reviewToClient(r: ReviewRow) {
  return {
    id: r.id,
    messageId: r.message_id,
    conversationId: r.conversation_id,
    conversationTitle: r.conversation_title ?? null,
    chatbot: r.chatbot ?? null,
    question: r.question_text,
    answer: r.answer_text,
    comment: r.comment,
    correctedAnswer: r.corrected_answer,
    status: r.status,
    createdBy: r.created_by,
    resolvedBy: r.resolved_by,
    resolvedAt: r.resolved_at,
    resolutionNote: r.resolution_note,
    createdAt: r.created_at,
  };
}

export type Review = ReturnType<typeof reviewToClient>;

/** Longest comment / corrected answer accepted, in characters. */
export const MAX_REVIEW_TEXT = 5000;
