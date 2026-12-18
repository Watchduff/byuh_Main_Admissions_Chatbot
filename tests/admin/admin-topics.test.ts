import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyTopic, countTopics, OTHER_TOPIC } from '@/lib/admin-topics';

test('classifies typical admissions questions', () => {
  assert.equal(classifyTopic('What TOEFL score do I need?'), 'English tests');
  assert.equal(classifyTopic('How do I get my I-20?'), 'I-20 and visa');
  assert.equal(classifyTopic('How much is tuition for international students?'), 'Cost and scholarships');
  assert.equal(classifyTopic('When is the application deadline for fall?'), 'Deadlines');
  assert.equal(classifyTopic('Can I transfer my credits from BYU-Idaho?'), 'Transfer students');
  assert.equal(classifyTopic('Do I need to send my transcripts?'), 'Requirements and documents');
  assert.equal(classifyTopic('How do I apply?'), 'Applying');
  assert.equal(classifyTopic('Is there on-campus housing?'), 'Housing and campus life');
  assert.equal(classifyTopic('What majors do you offer?'), 'Programs and majors');
});

test('uses whole words, not substrings', () => {
  // "pay" inside "paypal", "class" inside "classic", "fee" inside "feet".
  assert.equal(classifyTopic('Do you accept paypal'), OTHER_TOPIC);
  assert.equal(classifyTopic('I like classic music'), OTHER_TOPIC);
  assert.equal(classifyTopic('six feet tall'), OTHER_TOPIC);
});

test('is case-insensitive and handles punctuation around keywords', () => {
  assert.equal(classifyTopic('IELTS?'), 'English tests');
  assert.equal(classifyTopic('(visa)'), 'I-20 and visa');
});

test('earlier topics win when a question matches several', () => {
  // Mentions both an English test and applying: English tests is listed first.
  assert.equal(classifyTopic('Do I need IELTS to apply?'), 'English tests');
});

test('unrelated questions are Other', () => {
  assert.equal(classifyTopic('hello'), OTHER_TOPIC);
  assert.equal(classifyTopic(''), OTHER_TOPIC);
});

test('countTopics sorts by count, puts Other last and computes percentages', () => {
  const rows = countTopics([
    'hello',
    'hi there',
    'hey',
    'What TOEFL score?',
    'IELTS minimum?',
    'tuition cost',
  ]);
  assert.deepEqual(
    rows.map((r) => [r.label, r.count, r.pct]),
    [
      ['English tests', 2, 33],
      ['Cost and scholarships', 1, 17],
      [OTHER_TOPIC, 3, 50],
    ]
  );
});

test('countTopics of nothing is empty', () => {
  assert.deepEqual(countTopics([]), []);
});
