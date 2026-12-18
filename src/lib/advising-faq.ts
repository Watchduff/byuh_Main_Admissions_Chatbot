/**
 * Academic Advising's approved answers (exported from their Ivy chatbot as
 * "custom responses") turned into knowledge-base entries the chat route can
 * retrieve like any scraped page.
 *
 * Each CSV row has: Questions (variants separated by "|"), Answer, Intent Id,
 * Total Frequency, Last Used, Last Updated. Every row becomes one chunk in
 * byuh_chunks with source ADVISING_FAQ_SOURCE.
 *
 * The chunk URL is the first byuh.edu page the answer links to, plus a
 * "#advising-faq-<intent id>" fragment. The scraper strips fragments from the
 * URLs it saves and replaces chunks by exact URL, so a scrape can never
 * overwrite or delete these entries; the fragment is ignored when a student
 * follows the link.
 */

export const ADVISING_FAQ_SOURCE = 'advising_faq';
export const ADVISING_FALLBACK_URL = 'https://advising.byuh.edu';

export type AdvisingFaqEntry = {
  intentId: string;
  questions: string[];
  answer: string;
  url: string;
  title: string;
  lastUpdated: string | null;
  /** The text that is embedded and shown to the model. */
  content: string;
};

/** Parses RFC 4180 CSV: quoted fields may hold commas, quotes ("") and line breaks. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

/**
 * Tidies an answer's Markdown: joins "[text] (url)" into a working link,
 * repairs ")https://…)" typos, and drops stray "|" separators left over from
 * the export.
 */
export function cleanAnswer(answer: string): string {
  return answer
    .replace(/\r\n?/g, '\n')
    .replace(/\]\s+\((https?:\/\/)/g, ']($1')
    .replace(/\]\s*\)(https?:\/\/[^\s)]+)\)/g, ']($1)')
    .replace(/^\s*\|\s*/gm, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Every http(s) URL in the text, in order, without trailing punctuation. */
export function findUrls(text: string): string[] {
  return (text.match(/https?:\/\/[^\s)\]>"']+/g) ?? []).map((u) => u.replace(/[.,;:]+$/, ''));
}

function isByuhPage(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === 'byuh.edu' || host.endsWith('.byuh.edu');
  } catch {
    return false;
  }
}

/**
 * The page an entry points to: the first byuh.edu page the answer links to
 * (forms on other sites, like Jotform, and outside sites are skipped), or the
 * Academic Advising home page.
 */
export function pickPageUrl(answer: string): string {
  return findUrls(answer).find(isByuhPage) ?? ADVISING_FALLBACK_URL;
}

/** Splits "a | b | a" into distinct, trimmed question variants. */
export function splitQuestions(field: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of field.split('|')) {
    const q = raw.replace(/\s+/g, ' ').trim();
    const key = q.toLowerCase().replace(/[?.!\s]+$/, '');
    if (!q || seen.has(key)) continue;
    seen.add(key);
    out.push(q);
  }
  return out;
}

function toIsoDate(mmddyyyy: string): string | null {
  const m = mmddyyyy.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[1]}-${m[2]}` : null;
}

function buildContent(questions: string[], answer: string, lastUpdated: string | null): string {
  return [
    'BYU–Hawaii Academic Advising — approved answer',
    `Students ask: ${questions.join(' | ')}`,
    '',
    answer,
    ...(lastUpdated ? ['', `(Answer last updated by Academic Advising on ${lastUpdated}.)`] : []),
  ].join('\n');
}

/**
 * Turns the CSV into entries. Rows with no question or answer are skipped.
 * Rows whose cleaned answers are identical are merged into one entry (their
 * questions combined) so duplicates don't crowd out other results.
 */
export function parseAdvisingFaq(csvText: string): AdvisingFaqEntry[] {
  const [header, ...rows] = parseCsv(csvText);
  if (!header) return [];
  const col = (name: string) => header.findIndex((h) => h.trim().toLowerCase() === name.toLowerCase());
  const qi = col('Questions');
  const ai = col('Answer');
  const ii = col('Intent Id');
  const ui = col('Last Updated');
  if (qi < 0 || ai < 0) throw new Error('CSV needs "Questions" and "Answer" columns');

  const byAnswer = new Map<string, { intentId: string; questions: string[]; answer: string; lastUpdated: string | null }>();
  rows.forEach((r, n) => {
    const questions = splitQuestions(r[qi] ?? '');
    const answer = cleanAnswer(r[ai] ?? '');
    if (questions.length === 0 || !answer) return;
    const intentId = (ii >= 0 ? r[ii]?.trim() : '') || `row-${n + 2}`;
    const lastUpdated = ui >= 0 ? toIsoDate(r[ui] ?? '') : null;
    // Answers that differ only by trailing punctuation or spacing are duplicates.
    const key = answer.replace(/[\s.]+$/, '').replace(/\s+/g, ' ').toLowerCase();
    const existing = byAnswer.get(key);
    if (existing) {
      existing.questions = splitQuestions([...existing.questions, ...questions].join('|'));
      if (lastUpdated && (!existing.lastUpdated || lastUpdated > existing.lastUpdated)) {
        existing.lastUpdated = lastUpdated;
      }
    } else {
      byAnswer.set(key, { intentId, questions, answer, lastUpdated });
    }
  });

  return [...byAnswer.values()].map((e) => {
    const url = `${pickPageUrl(e.answer).split('#')[0]}#advising-faq-${e.intentId}`;
    return {
      ...e,
      url,
      title: `Academic Advising: ${e.questions[0]}`,
      content: buildContent(e.questions, e.answer, e.lastUpdated),
    };
  });
}
