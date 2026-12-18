import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEPARTMENTS, departmentForPage, departmentLabel, hasDepartment } from '../../src/lib/departments';
import { SITE_CONFIGS } from '../../src/lib/scraper';
import { ADVISING_FAQ_SOURCE } from '../../src/lib/advising-faq';

test('every scraped site is filed under a main department', () => {
  const missing = SITE_CONFIGS.filter((s) => !hasDepartment(s.source)).map((s) => s.source);
  assert.deepEqual(missing, [], `add these sources to src/lib/departments.ts: ${missing.join(', ')}`);
  assert.ok(hasDepartment(ADVISING_FAQ_SOURCE));
});

test('no source is filed under two departments', () => {
  const all = DEPARTMENTS.flatMap((d) => d.sources);
  const dupes = all.filter((s, i) => all.indexOf(s) !== i);
  assert.deepEqual(dupes, []);
});

test('every department lists a real source and has a unique id', () => {
  const known = new Set([...SITE_CONFIGS.map((s) => s.source), ADVISING_FAQ_SOURCE]);
  for (const d of DEPARTMENTS) {
    assert.ok(d.sources.length > 0, `${d.id} has no sources`);
    for (const s of d.sources) assert.ok(known.has(s), `${d.id} lists unknown source ${s}`);
  }
  const ids = DEPARTMENTS.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('sub-sites roll up into their main department', () => {
  assert.equal(departmentForPage('housing_operations', 'https://housingoperations.byuh.edu/x'), 'housing');
  assert.equal(departmentForPage('faculty_of_sciences', 'https://sciences.byuh.edu/'), 'faculties');
  assert.equal(departmentForPage('advising_faq', 'https://advising.byuh.edu/#advising-faq-3'), 'advising');
  assert.equal(departmentForPage('financial_services', 'https://financialservices.byuh.edu/'), 'financial_aid');
});

test('main-site pages are sorted by path', () => {
  assert.equal(departmentForPage('homepage', 'https://www.byuh.edu/admissions-aid'), 'admissions');
  assert.equal(departmentForPage('homepage', 'https://www.byuh.edu/academic-programs'), 'academics');
  assert.equal(departmentForPage('homepage', 'https://www.byuh.edu/Student-Life/clubs'), 'student_life');
  assert.equal(departmentForPage('homepage', 'https://www.byuh.edu/about/brief-history'), 'university');
  assert.equal(departmentForPage('homepage', 'https://www.byuh.edu/academicsx'), 'university');
  assert.equal(departmentForPage('homepage', 'not a url'), 'university');
});

test('unknown sources fall back, labels read well', () => {
  assert.equal(departmentForPage('brand_new_site', 'https://new.byuh.edu/'), 'university');
  assert.equal(departmentLabel('health_support'), 'Health, Counseling & Student Support');
  assert.equal(departmentLabel('nope'), 'Other');
});
