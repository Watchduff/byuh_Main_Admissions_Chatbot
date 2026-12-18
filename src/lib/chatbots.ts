// The campus chatbots that share this admin panel. Each chatbot is its own
// Vercel site, but they all use the same database, so every conversation is
// tagged with the chatbot it came from (`conversations.chatbot`). The admin
// panel uses the tag to keep each chatbot's conversations in its own category.
//
// Each site says which chatbot it is with the CHATBOT environment variable,
// for example CHATBOT=financial_aid. A site without it is Admissions, so the
// admissions site needs no change. The chatbots are the main departments in
// src/lib/departments.ts; a site's CHATBOT value is its department id.
// Browser-safe: no database or Node imports.

import { DEPARTMENTS } from './departments';

export interface Chatbot {
  id: string;
  label: string;
}

/**
 * One chatbot per main BYU–Hawaii department, in the same order and with the
 * same ids and names as the scraper's departments (src/lib/departments.ts).
 */
export const CHATBOTS: readonly Chatbot[] = DEPARTMENTS.map((d) => ({ id: d.id, label: d.label }));

export const DEFAULT_CHATBOT = 'admissions';

/** What a chatbot id may look like: lowercase letters, digits and underscores. */
const CHATBOT_ID = /^[a-z0-9_]{1,40}$/;

/** True if `value` has the shape of a chatbot id (listed or not). */
export function isChatbotId(value: unknown): value is string {
  return typeof value === 'string' && CHATBOT_ID.test(value);
}

/**
 * The chatbot this site is. Reads CHATBOT from the environment; missing or
 * malformed values fall back to Admissions, so a typo never stops chats from
 * being saved.
 */
export function currentChatbot(env: Record<string, string | undefined> = process.env): string {
  const value = env.CHATBOT?.trim().toLowerCase();
  return isChatbotId(value) ? value : DEFAULT_CHATBOT;
}

/** Display name for a chatbot id. Ids not in CHATBOTS are shown title-cased. */
export function chatbotLabel(id: string): string {
  const known = CHATBOTS.find((c) => c.id === id);
  if (known) return known.label;
  return id
    .split('_')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * The categories to show: every listed chatbot, then any other ids found in
 * the database (a site set up before it was added to CHATBOTS), with counts.
 */
export function chatbotCategories(counts: Record<string, number>): Array<Chatbot & { count: number }> {
  const listed = CHATBOTS.map((c) => ({ ...c, count: counts[c.id] ?? 0 }));
  const extra = Object.keys(counts)
    .filter((id) => !CHATBOTS.some((c) => c.id === id))
    .sort()
    .map((id) => ({ id, label: chatbotLabel(id), count: counts[id] }));
  return [...listed, ...extra];
}
