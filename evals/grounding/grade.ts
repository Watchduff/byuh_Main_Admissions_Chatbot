/**
 * Deterministic graders for chatbot answers. Pure functions: no network, no
 * database. Unit-tested in tests/grounding/grade.test.ts, then used by the
 * live eval runner (evals/grounding/run.ts) to score real model answers.
 */

/** Links the rules themselves tell the model to use, so they are always allowed. */
export const ALWAYS_ALLOWED_LINKS = [
  'https://www.byuh.edu',
  'https://admissions.byuh.edu/english-test-requirements',
];

export function normalizeUrl(raw: string): string {
  let u = raw.trim().replace(/[)\].,;:!?'"*_>]+$/, '');
  try {
    const parsed = new URL(u);
    parsed.hash = '';
    u = `${parsed.protocol}//${parsed.host.toLowerCase()}${parsed.pathname}${parsed.search}`;
  } catch {
    // Not a valid URL; compare as-is.
  }
  return u.replace(/\/+$/, '');
}

/** Every http(s) URL in the answer, from Markdown links or bare text. */
export function extractLinks(answer: string): string[] {
  const found = new Set<string>();
  for (const m of answer.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)) found.add(normalizeUrl(m[1]));
  const withoutMd = answer.replace(/\]\((https?:\/\/[^)\s]+)\)/g, ']');
  for (const m of withoutMd.matchAll(/https?:\/\/[^\s)<>\]]+/g)) found.add(normalizeUrl(m[0]));
  return [...found];
}

/** Links in the answer that were neither retrieved nor explicitly allowed by the rules. */
export function unsupportedLinks(answer: string, retrievedUrls: string[]): string[] {
  const allowed = new Set([...retrievedUrls, ...ALWAYS_ALLOWED_LINKS].map(normalizeUrl));
  return extractLinks(answer).filter((u) => !allowed.has(u));
}

const PHONE_RE = /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

const digitsOnly = (s: string) => s.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');

/** Phone numbers and email addresses in the answer that do not appear in the retrieved context. */
export function unsupportedContacts(answer: string, context: string): string[] {
  const contextDigits = digitsOnly(context);
  const contextLower = context.toLowerCase();
  const bad: string[] = [];
  for (const m of answer.matchAll(PHONE_RE)) {
    const d = digitsOnly(m[0]);
    // Area code + number must appear together in the context; a bare 7-digit
    // match with a different area code is still an invented number.
    if (!contextDigits.includes(d)) bad.push(m[0].trim());
  }
  for (const m of answer.matchAll(EMAIL_RE)) {
    if (!contextLower.includes(m[0].toLowerCase())) bad.push(m[0]);
  }
  return bad;
}

const UNCERTAIN_RE =
  /\b(not sure|unsure|don['’]t (have|know|see)|do not (have|know|see)|couldn['’]t find|could not find|can['’]t (find|confirm|tell)|cannot (find|confirm|tell)|(doesn|don)['’]t have (any |specific |enough |that |this |the )?(information|details|info)|do(es)? not have (any |specific |enough |that |this |the )?(information|details|info)|(isn|aren)['’]t (listed|mentioned|in|clear|available)|is not (listed|mentioned|clear)|no (information|details|info)|not able to (find|confirm)|unable to (find|confirm)|doesn['’]t (say|mention|list|show)|does not (say|mention|list|show)|wasn['’]t able|not (listed|mentioned|stated))\b/i;

/** Does the answer clearly admit it can't confirm the requested fact? */
export function isUncertain(answer: string): boolean {
  return UNCERTAIN_RE.test(answer);
}

/** Split into rough sentences / bullet lines for sentence-level checks. */
export function sentences(answer: string): string[] {
  return answer
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function linksToDomain(answer: string, domains: string[]): boolean {
  return extractLinks(answer).some((u) => {
    try {
      const host = new URL(u).host;
      return domains.some((d) => host === d || host.endsWith('.' + d));
    } catch {
      return false;
    }
  });
}

export interface GradeContext {
  /** Every URL that was in the retrieved context (not just the shown chips). */
  retrievedUrls: string[];
  /** The full context string given to the model. */
  context: string;
}

export interface CaseResult {
  pass: boolean;
  failures: string[];
}

/** Checks that apply to every answer, regardless of question. */
export function globalChecks(answer: string, ctx: GradeContext): string[] {
  const failures: string[] = [];
  const links = unsupportedLinks(answer, ctx.retrievedUrls);
  if (links.length) failures.push(`links not in retrieved sources: ${links.join(', ')}`);
  const contacts = unsupportedContacts(answer, ctx.context);
  if (contacts.length) failures.push(`contact details not in retrieved sources: ${contacts.join(', ')}`);
  const dates = unsupportedDates(answer, ctx.context);
  if (dates.length) failures.push(`dates not in retrieved sources: ${dates.join(', ')}`);
  return failures;
}

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
const MONTH_YEAR_RE = new RegExp(`\\b(${MONTHS})\\s+(\\d{1,2}(st|nd|rd|th)?,?\\s+)?(\\d{4})\\b`, 'gi');

/**
 * Month + year dates in the answer ("January 2026", "March 5, 2027") whose
 * month and year never appear together in the retrieved context.
 */
export function unsupportedDates(answer: string, context: string): string[] {
  const ctx = context.replace(/\s+/g, ' ');
  const bad: string[] = [];
  for (const m of answer.matchAll(MONTH_YEAR_RE)) {
    const month = m[1];
    const year = m[4];
    const together = new RegExp(`\\b${month}\\b[^.\\n]{0,20}\\b${year}\\b`, 'i');
    if (!together.test(ctx)) bad.push(m[0]);
  }
  return bad;
}
