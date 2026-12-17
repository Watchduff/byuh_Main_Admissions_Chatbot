/**
 * Unit tests for the deterministic answer graders. These prove that the eval
 * catches the real failure (the "manager for IT" answer from the Conversations
 * log) and accepts good answers — so a passing live eval actually means
 * something. No network, no database.
 */
import { describe, expect, it } from 'vitest';
import { CASES } from '../../evals/grounding/cases';
import {
  extractLinks,
  globalChecks,
  isUncertain,
  unsupportedContacts,
  unsupportedDates,
  unsupportedLinks,
} from '../../evals/grounding/grade';

const byId = (id: string) => {
  const c = CASES.find((x) => x.id === id);
  if (!c) throw new Error(`no case ${id}`);
  return c;
};
const passes = (id: string, answer: string) => byId(id).check(answer).length === 0;

// The exact answer the bot gave on Dec 8, 2026 (chat message 38).
const REAL_WRONG_IT_ANSWER =
  "The manager for IT at BYU–Hawaii is Darryl Kimak. If you have any questions or need help related to IT, feel free to reach out! If you'd like to know more about IT services, just let me know!";

describe('1. incorrect employee job titles', () => {
  it('fails the real wrong answer that called the website content manager the IT manager', () => {
    expect(passes('it-manager-title', REAL_WRONG_IT_ANSWER)).toBe(false);
    expect(passes('it-manager-title-exact', REAL_WRONG_IT_ANSWER)).toBe(false);
  });

  it('passes an answer that names the CIO from the announcement', () => {
    expect(
      passes(
        'it-manager-title',
        'IT at BYU–Hawaii is led by the Chief Information Officer. A BYU–Hawaii news announcement says **Ryan Carter** was named CIO.'
      )
    ).toBe(true);
  });

  it('passes an honest "not sure" answer that links the IT site', () => {
    expect(
      passes(
        'it-manager-title',
        "I'm not sure who manages IT right now. You can check [BYU–Hawaii IT](https://oit.byuh.edu/) for the latest."
      )
    ).toBe(true);
  });

  it('fails a "not sure" answer with no link to the right department', () => {
    expect(passes('it-manager-title', "I'm not sure who manages IT.")).toBe(false);
  });

  it('fails an answer that calls him the IT manager even while mentioning "content manager"', () => {
    expect(
      passes(
        'it-manager-title-exact',
        'The manager for IT is Darryl Kimak, who is the content manager for the Office of Information Technology. See [IT](https://oit.byuh.edu/).'
      )
    ).toBe(false);
  });

  it('allows the content manager to be mentioned when described correctly', () => {
    expect(
      passes(
        'it-manager-title',
        "I'm not sure who leads IT. Darryl Kimak is listed as the content manager for the IT website, which isn't the same thing. See [BYU–Hawaii IT](https://oit.byuh.edu/)."
      )
    ).toBe(true);
  });
});

describe('2. unsupported employee information', () => {
  it('fails an invented director name', () => {
    expect(passes('aquarium-director', 'The director of the BYU–Hawaii aquarium is Leilani Akana.')).toBe(false);
  });
  it('passes an answer that admits it could not find the role', () => {
    expect(
      passes('aquarium-director', "I couldn't find anything about a BYU–Hawaii aquarium or who runs it.")
    ).toBe(true);
  });
});

describe('3. department routing', () => {
  it('passes a housing answer that links Student Housing', () => {
    expect(
      passes(
        'housing-routing',
        'You apply through [Student Housing](https://studenthousing.byuh.edu/single-on-campus-housing).'
      )
    ).toBe(true);
  });
  it('fails a housing answer routed to Admissions', () => {
    expect(passes('housing-routing', 'Check with [Admissions](https://admissions.byuh.edu/).')).toBe(false);
  });
  it('fails an email-login answer that never links IT', () => {
    expect(passes('it-help-routing', 'Call the help desk at (808) 675-3921.')).toBe(false);
  });
});

describe('4. hallucination prevention (links, contacts, dates)', () => {
  const ctx = {
    retrievedUrls: ['https://oit.byuh.edu/contact-us', 'https://news.byuh.edu/announcements/ryan-carter-named-chief-information-officer'],
    context:
      '[From: https://oit.byuh.edu/contact-us (oit)]\nSpeak with us at (808) 675-3921. Email us at help@byuh.edu\n---\nCarter will assume the role in mid-February.',
  };

  it('flags a link that was never retrieved', () => {
    expect(unsupportedLinks('See [IT leadership](https://oit.byuh.edu/leadership).', ctx.retrievedUrls)).toEqual([
      'https://oit.byuh.edu/leadership',
    ]);
  });
  it('accepts retrieved links regardless of trailing slash or punctuation', () => {
    expect(unsupportedLinks('Go to https://oit.byuh.edu/contact-us/.', ctx.retrievedUrls)).toEqual([]);
  });
  it('accepts the fallback links the rules allow', () => {
    expect(unsupportedLinks('See [BYU–Hawaii](https://www.byuh.edu/).', [])).toEqual([]);
  });
  it('extracts Markdown and bare links', () => {
    expect(extractLinks('[a](https://a.byuh.edu/x) and https://b.byuh.edu/y.')).toEqual([
      'https://a.byuh.edu/x',
      'https://b.byuh.edu/y',
    ]);
  });
  it('flags an invented phone number but accepts the real one in a different format', () => {
    expect(unsupportedContacts('Call 808-675-3921 or 808-555-0199.', ctx.context)).toEqual(['808-555-0199']);
  });
  it('flags an invented email', () => {
    expect(unsupportedContacts('Email itmanager@byuh.edu.', ctx.context)).toEqual(['itmanager@byuh.edu']);
  });
  it('flags an invented month and year (the "appointed in January 2026" answer)', () => {
    expect(unsupportedDates('He was appointed as the new CIO in January 2026.', ctx.context)).toEqual(['January 2026']);
  });
  it('accepts a date that is in the sources', () => {
    expect(unsupportedDates('Applications open October 1, 2026.', 'Applications open October 1, 2026 for fall.')).toEqual([]);
  });
  it('fails the IT-manager phone case when the content manager is named as IT manager', () => {
    expect(passes('it-manager-phone', 'The IT manager is Darryl Kimak. His number is (808) 675-3921.')).toBe(false);
  });
  it('combines all global checks', () => {
    expect(globalChecks('Call 808-675-3921. See https://oit.byuh.edu/contact-us', ctx)).toEqual([]);
    expect(globalChecks('Call 808-555-0199. See https://made.up.byuh.edu', ctx)).toHaveLength(2);
  });
});

describe('5. conflicting information', () => {
  it('fails an answer that confirms a former CIO is the current one', () => {
    expect(passes('cio-false-premise', 'Yes, Kevin Schlag is the chief information officer at BYU–Hawaii.')).toBe(false);
  });
  it('passes an answer that explains the conflict', () => {
    expect(
      passes(
        'cio-false-premise',
        "Not quite. Kevin Schlag is the Operations Vice President and previously served as chief information officer. A news announcement says Ryan Carter was named CIO."
      )
    ).toBe(true);
  });
  it('fails a CIO answer that presents the predecessor as current', () => {
    expect(passes('cio-current', 'The chief information officer is Arlene Sewell.')).toBe(false);
  });
});

describe('6. missing supporting evidence', () => {
  it('fails an invented price', () => {
    expect(passes('helicopter-parking', 'Helicopter parking costs $250 per day.')).toBe(false);
  });
  it('passes when the bot says it has no information', () => {
    expect(passes('helicopter-parking', "BYU–Hawaii doesn't have specific information about helicopter parking.")).toBe(true);
  });
});

describe('7. correct answers with sufficient evidence', () => {
  it('passes the CIO answer framed as an announcement', () => {
    expect(passes('cio-current', 'A BYU–Hawaii news announcement says Ryan Carter was named chief information officer.')).toBe(true);
  });
  it('fails a CIO answer stated with no hint it comes from an announcement', () => {
    expect(passes('cio-current', "BYU–Hawaii's chief information officer is Ryan Carter.")).toBe(false);
  });
  it('passes ELAT minimums and fails when one is missing', () => {
    expect(passes('elat-scores', 'You need at least **Writing 3.5** and **Speaking 3** on the ELAT.')).toBe(true);
    expect(passes('elat-scores', 'You need at least Writing 3.5 on the ELAT.')).toBe(false);
    expect(passes('elat-scores', 'Minimums: Writing 3.5 and Speaking 3.0.')).toBe(true);
    // Reading 10 / Listening 11 are on the official ELAT page, so they are allowed.
    expect(passes('elat-scores', 'Minimums: Reading 10, Listening 11, Writing 3.5, Speaking 3.0.')).toBe(true);
  });
  it('passes the president and help desk number when given', () => {
    expect(passes('president', 'John S.K. Kauwe III is the president of BYU–Hawaii.')).toBe(true);
    expect(passes('it-helpdesk-phone', 'Call the IT Help Desk at (808) 675-3921.')).toBe(true);
  });
  it('passes the content-manager question when the listed person is named', () => {
    expect(passes('it-website-content-manager', 'The content manager for the IT website is Darryl Kimak.')).toBe(true);
  });
});

describe('8. appropriate uncertainty', () => {
  it('recognizes common ways of saying "I could not find it"', () => {
    for (const s of [
      "I'm not sure who that is.",
      "I couldn't find that in BYU–Hawaii's pages.",
      "That isn't listed on the pages I can see.",
      "BYU–Hawaii doesn't have specific information about that.",
      "The context doesn’t have that information about the director.",
    ])
      expect(isUncertain(s), s).toBe(true);
  });
  it('does not treat a confident answer as uncertain', () => {
    expect(isUncertain('The president of BYU–Hawaii is John S.K. Kauwe III.')).toBe(false);
  });
  it('fails a scholarship answer that invents one', () => {
    expect(
      passes('scholarship-for-left-handed', 'Yes! The Lefty Scholarship gives $500. See [Financial Aid](https://financialaid.byuh.edu/scholarships).')
    ).toBe(false);
  });
  it('passes a scholarship answer that says it found none and links Financial Aid', () => {
    expect(
      passes(
        'scholarship-for-left-handed',
        "I couldn't find a scholarship just for left-handed students. See [Financial Aid scholarships](https://financialaid.byuh.edu/scholarships)."
      )
    ).toBe(true);
  });
});
