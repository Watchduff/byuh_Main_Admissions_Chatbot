import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ADVISING_FAQ_SOURCE,
  cleanAnswer,
  parseAdvisingFaq,
  parseCsv,
  pickPageUrl,
  splitQuestions,
} from '@/lib/advising-faq';

const HEADER = 'Questions,Answer,Intent Id,Total Frequency,Last Used,Last Updated';

test('parseCsv handles quoted commas, doubled quotes, line breaks and a BOM', () => {
  const rows = parseCsv('﻿a,b\r\n"x, y","say ""hi""\nline 2"\r\n');
  assert.deepEqual(rows, [
    ['a', 'b'],
    ['x, y', 'say "hi"\nline 2'],
  ]);
});

test('splitQuestions trims, collapses spaces and drops repeats', () => {
  assert.deepEqual(splitQuestions('can i retake a class? | Can I retake a class |  repeat   a class |'), [
    'can i retake a class?',
    'repeat a class',
  ]);
});

test('cleanAnswer repairs the export\'s broken Markdown links', () => {
  assert.equal(cleanAnswer('See [here] (https://a.byuh.edu/x).'), 'See [here](https://a.byuh.edu/x).');
  assert.equal(cleanAnswer('[click here] )https://catalog.byuh.edu/program)'), '[click here](https://catalog.byuh.edu/program)');
  assert.equal(cleanAnswer('Yes.\n | Phone: 808'), 'Yes.\nPhone: 808');
});

test('pickPageUrl prefers byuh.edu pages and falls back to Advising', () => {
  assert.equal(
    pickPageUrl('Use [form](https://byuh.jotform.com/drop) or the [calendar](https://registrar.byuh.edu/academic-calendar).'),
    'https://registrar.byuh.edu/academic-calendar'
  );
  assert.equal(pickPageUrl('Try [this quiz](https://onetinterestprofiler.org/).'), 'https://advising.byuh.edu');
  assert.equal(pickPageUrl('No links at all.'), 'https://advising.byuh.edu');
});

test('a row becomes one entry with a scrape-proof URL and searchable content', () => {
  const csv = `${HEADER}\nWho is my advisor? | find my advisor,"Advisors are by major. [Advisors](https://advising.byuh.edu/academic-advisors)",123,28,11/02/2026,04/02/2026\n`;
  const [e] = parseAdvisingFaq(csv);
  assert.equal(e.intentId, '123');
  assert.equal(e.url, 'https://advising.byuh.edu/academic-advisors#advising-faq-123');
  assert.equal(e.lastUpdated, '2026-04-02');
  assert.match(e.content, /Students ask: Who is my advisor\? \| find my advisor/);
  assert.match(e.content, /Advisors are by major\./);
  assert.match(e.content, /last updated by Academic Advising on 2026-04-02/);
});

test('rows with the same answer are merged; empty rows are skipped', () => {
  const csv = [
    HEADER,
    'can i retake a class?,Depends on the course.,1,0,,04/03/2026',
    'repeat a class,Depends on the course,2,0,,09/15/2026',
    ',Answer with no question,3,0,,',
    'Question with no answer,,4,0,,',
  ].join('\n');
  const entries = parseAdvisingFaq(csv);
  assert.equal(entries.length, 1);
  assert.deepEqual(entries[0].questions, ['can i retake a class?', 'repeat a class']);
  assert.equal(entries[0].lastUpdated, '2026-09-15');
});

test('missing required columns is an error, not an empty import', () => {
  assert.throws(() => parseAdvisingFaq('Foo,Bar\n1,2\n'), /Questions/);
});

test('the shipped Advising file parses into well-formed entries', () => {
  const entries = parseAdvisingFaq(readFileSync('data/advising-faq.csv', 'utf8'));
  assert.ok(entries.length >= 50, `only ${entries.length} entries`);
  const urls = new Set<string>();
  for (const e of entries) {
    assert.ok(e.questions.length > 0 && e.answer.length > 0, e.intentId);
    assert.match(e.url, /^https:\/\/([a-z0-9-]+\.)*byuh\.edu[^#]*#advising-faq-/, e.url);
    assert.ok(!urls.has(e.url), `duplicate URL ${e.url}`);
    urls.add(e.url);
    assert.doesNotMatch(e.answer, /\]\s+\(http/, `unrepaired link in ${e.intentId}`);
    assert.ok(e.content.length < 4000, `entry ${e.intentId} is too long to embed as one chunk`);
  }
  assert.equal(ADVISING_FAQ_SOURCE, 'advising_faq');
});
