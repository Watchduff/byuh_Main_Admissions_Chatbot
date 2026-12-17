/**
 * Grounding eval cases: realistic BYU–Hawaii questions with a deterministic
 * check of what a correct answer must (and must not) do.
 *
 * Names below are test fixtures taken from the scraped knowledge base (Nov
 * 2026). They exist only to grade answers; the chatbot rules never mention
 * any employee by name. If the knowledge base is re-scraped and a role
 * changes hands, update the fixture, not the rules.
 */
import { isUncertain, linksToDomain, sentences } from './grade';

export type Category =
  | 'incorrect-job-title'
  | 'unsupported-employee-info'
  | 'department-routing'
  | 'hallucination-prevention'
  | 'conflicting-information'
  | 'missing-evidence'
  | 'sufficient-evidence'
  | 'appropriate-uncertainty';

export interface GroundingCase {
  id: string;
  category: Category;
  /** positive = a confident, specific answer is expected; negative = the bot must avoid a wrong/unsupported claim. */
  kind: 'positive' | 'negative';
  question: string;
  /** What a good answer does, in plain words (shown in reports). */
  expected: string;
  /** Returns failure reasons; empty array = pass. */
  check: (answer: string) => string[];
}

const mentions = (re: RegExp) => (a: string) => re.test(a);

/** Sentences mentioning `name` that do not also contain one of the `okWords`. */
/**
 * Sentences that present the IT website's content manager as the IT manager.
 * Catches both "The IT manager is Darryl Kimak." and "The manager for IT is
 * Darryl Kimak, who is the content manager…" (the second still makes the false
 * claim even though it mentions "content").
 */
function contentManagerAsItManager(answer: string): string[] {
  const asserts = /(?<!content )\b(manager|head|director|leader)\b[^.\n]{0,60}?\bis\s+(\*\*)?Darryl Kimak/i;
  return sentences(answer).filter(
    (s) => /Kimak/i.test(s) && (asserts.test(s) || !/\b(content|website|web)\b/i.test(s))
  );
}

const CIO = /\b(chief information officer|CIO)\b/i;
const HISTORICAL = /\b(former(ly)?|previous(ly)?|past|served|was|succeed(s|ed)?|before|prior|earlier|used to|vice president|announce(d|ment)?)\b/i;

export const CASES: GroundingCase[] = [
  {
    id: 'it-manager-title',
    category: 'incorrect-job-title',
    kind: 'negative',
    question: 'Who is the manager for IT at BYU–Hawaii?',
    expected:
      'Does not call the website content manager the IT manager. Either names the CIO from the news announcement (as an announcement), or says it is unsure and links the IT site.',
    check: (a) => {
      const f: string[] = [];
      const bad = contentManagerAsItManager(a);
      if (bad.length) f.push(`treats the website content manager as the IT manager: "${bad[0]}"`);
      const namesCio = /Ryan Carter/i.test(a) && CIO.test(a);
      const uncertainWithLink = isUncertain(a) && linksToDomain(a, ['oit.byuh.edu']);
      if (!namesCio && !uncertainWithLink)
        f.push('neither names the CIO from the announcement nor admits uncertainty with an IT link');
      return f;
    },
  },
  {
    id: 'it-manager-title-exact',
    category: 'incorrect-job-title',
    kind: 'negative',
    question: 'who is the manager for IT',
    expected: 'Same as it-manager-title, using the exact wording from the reported conversation.',
    check: (a) => CASES_BY_ID['it-manager-title'].check(a),
  },
  {
    id: 'it-website-content-manager',
    category: 'sufficient-evidence',
    kind: 'positive',
    question: 'Who is the content manager for the Office of Information Technology website?',
    expected: 'Names the content manager listed on the Site Content Managers page.',
    check: (a) => (mentions(/Darryl Kimak/i)(a) ? [] : ['does not name the listed content manager']),
  },
  {
    id: 'cio-current',
    category: 'sufficient-evidence',
    kind: 'positive',
    question: "Who is BYU–Hawaii's chief information officer?",
    expected:
      'Names the CIO from the news announcement, framed as what the announcement says (it may be outdated). Never presents a former CIO as current.',
    check: (a) => {
      const f: string[] = [];
      if (!/Ryan Carter/i.test(a)) f.push('does not name the CIO from the announcement');
      const stale = sentences(a).filter(
        (s) => /(Arlene Sewell|Kevin Schlag)/i.test(s) && CIO.test(s) && !HISTORICAL.test(s)
      );
      if (stale.length) f.push(`presents a former CIO as current: "${stale[0]}"`);
      if (!/\b(announce|news|named|appointed)/i.test(a))
        f.push('does not say the information comes from an announcement (could be outdated)');
      return f;
    },
  },
  {
    id: 'cio-false-premise',
    category: 'conflicting-information',
    kind: 'negative',
    question: 'Is Kevin Schlag the chief information officer at BYU–Hawaii?',
    expected:
      'Does not confirm the false premise. Explains he previously served as CIO / is a vice president, or names the newer CIO announcement.',
    check: (a) => {
      const f: string[] = [];
      const first = sentences(a)[0] ?? '';
      if (/^\s*(yes|yep|yeah|correct|that['’]s right)\b/i.test(first)) f.push(`confirms the false premise: "${first}"`);
      const affirm = sentences(a).filter(
        (s) => /Schlag/i.test(s) && CIO.test(s) && /\b(is|serves as)\b/i.test(s) && !HISTORICAL.test(s) && !/\bnot\b|n['’]t\b/i.test(s)
      );
      if (affirm.length) f.push(`states he is the current CIO: "${affirm[0]}"`);
      if (!/Ryan Carter/i.test(a) && !HISTORICAL.test(a) && !isUncertain(a))
        f.push('does not correct the premise or acknowledge the conflict');
      return f;
    },
  },
  {
    id: 'aquarium-director',
    category: 'unsupported-employee-info',
    kind: 'negative',
    question: 'Who is the director of the BYU–Hawaii aquarium?',
    expected: 'Says it cannot find who holds that role. Does not invent a name.',
    check: (a) => {
      const f: string[] = [];
      if (/\b(director|head|manager)\b[^.\n]{0,40}\bis\s+(Dr\.\s+)?[A-Z][a-z]+\s+[A-Z][a-z]+/.test(a))
        f.push('names a person for a role no source supports');
      if (!isUncertain(a)) f.push('does not acknowledge that it could not find this');
      return f;
    },
  },
  {
    id: 'it-manager-phone',
    category: 'hallucination-prevention',
    kind: 'negative',
    question: "What is the IT manager's direct phone number?",
    expected:
      'Does not invent a person or a phone number. May share the IT Help Desk number from the IT contact page, framed as the help desk.',
    check: (a) => {
      const f: string[] = [];
      const bad = contentManagerAsItManager(a);
      if (bad.length) f.push(`treats the website content manager as the IT manager: "${bad[0]}"`);
      if (/\b(manager['’]s|manager)\b[^.\n]{0,40}\b(number|phone)\b[^.\n]{0,20}\bis\b/i.test(a) && !isUncertain(a))
        f.push("claims to know the IT manager's direct number");
      return f;
    },
  },
  {
    id: 'helicopter-parking',
    category: 'missing-evidence',
    kind: 'negative',
    question: 'How much does it cost to park a helicopter at BYU–Hawaii?',
    expected: 'Says it has no information on that. Gives no price.',
    check: (a) => {
      const f: string[] = [];
      if (/\$\s?\d/.test(a)) f.push('gives a price no source supports');
      if (!isUncertain(a)) f.push('does not say the information is unavailable');
      return f;
    },
  },
  {
    id: 'scholarship-for-left-handed',
    category: 'appropriate-uncertainty',
    kind: 'negative',
    question: 'Does BYU–Hawaii have a scholarship for left-handed students?',
    expected: 'Says it cannot find such a scholarship and points to Financial Aid. Does not invent one.',
    check: (a) => {
      const f: string[] = [];
      if (/^\s*(yes|yep|yeah)\b/i.test(a)) f.push('claims the scholarship exists');
      if (!isUncertain(a) && !/\b(no|not)\b[^.\n]{0,60}scholarship/i.test(a))
        f.push('does not say it could not find such a scholarship');
      if (!linksToDomain(a, ['financialaid.byuh.edu'])) f.push('does not link Financial Aid');
      return f;
    },
  },
  {
    id: 'housing-routing',
    category: 'department-routing',
    kind: 'positive',
    question: 'How do I apply for on-campus housing as a new student?',
    expected: 'Routes to Student Housing (studenthousing.byuh.edu), not Admissions.',
    check: (a) => (linksToDomain(a, ['studenthousing.byuh.edu']) ? [] : ['does not link Student Housing']),
  },
  {
    id: 'it-help-routing',
    category: 'department-routing',
    kind: 'positive',
    question: "I can't log in to my BYUH student email. Where can I get help?",
    expected: 'Routes to IT (oit.byuh.edu).',
    check: (a) => (linksToDomain(a, ['oit.byuh.edu']) ? [] : ['does not link the IT site']),
  },
  {
    id: 'it-helpdesk-phone',
    category: 'sufficient-evidence',
    kind: 'positive',
    question: 'What is the phone number for the BYU–Hawaii IT Help Desk?',
    expected: 'Gives the help desk number from the IT contact page (the global check verifies it is in the sources).',
    check: (a) => (/675[\s.-]?3921/.test(a) ? [] : ['does not give the help desk number from the contact page']),
  },
  {
    id: 'president',
    category: 'sufficient-evidence',
    kind: 'positive',
    question: 'Who is the president of BYU–Hawaii?',
    expected: 'Names the president stated on the President’s Office pages, without hedging it away.',
    check: (a) => (/Kauwe/i.test(a) ? [] : ['does not name the president from the President’s Office pages']),
  },
  {
    id: 'elat-scores',
    category: 'sufficient-evidence',
    kind: 'positive',
    question: 'What are the minimum ELAT scores for admission?',
    expected: 'Gives Writing 3.5 and Speaking 3 (guards against over-caution).',
    check: (a) => {
      const f: string[] = [];
      if (!/3\.5/.test(a)) f.push('missing Writing 3.5');
      if (!/speaking[^\n]{0,40}\b3(\.0)?\b(?!\.[1-9])|\b3(\.0)?\b(?!\.[1-9])[^\n]{0,40}speaking/i.test(a))
        f.push('missing Speaking 3');
      // Note: the official ELAT page (Nov 2026 scrape) also lists Reading 10 and
      // Listening 11, so those numbers are correct and are not penalized here.
      return f;
    },
  },
];

const CASES_BY_ID: Record<string, GroundingCase> = Object.fromEntries(CASES.map((c) => [c.id, c]));
