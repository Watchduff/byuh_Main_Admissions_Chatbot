import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHATBOTS, chatbotCategories, chatbotLabel, currentChatbot, isChatbotId } from '../../src/lib/chatbots';
import { DEPARTMENTS } from '../../src/lib/departments';

test('currentChatbot defaults to admissions', () => {
  assert.equal(currentChatbot({}), 'admissions');
  assert.equal(currentChatbot({ CHATBOT: '' }), 'admissions');
  assert.equal(currentChatbot({ CHATBOT: 'bad value!' }), 'admissions');
});

test('currentChatbot reads and normalises CHATBOT', () => {
  assert.equal(currentChatbot({ CHATBOT: 'financial_aid' }), 'financial_aid');
  assert.equal(currentChatbot({ CHATBOT: '  Housing ' }), 'housing');
});

test('isChatbotId only accepts safe ids', () => {
  assert.ok(isChatbotId('advising'));
  assert.ok(!isChatbotId("x' OR 1=1"));
  assert.ok(!isChatbotId(null));
  assert.ok(!isChatbotId('a'.repeat(41)));
});

test('chatbotLabel uses the list, then title-cases unknown ids', () => {
  assert.equal(chatbotLabel('financial_aid'), 'Financial Aid & Student Finances');
  assert.equal(chatbotLabel('career_services'), 'Career Services');
});

test('chatbotCategories lists every chatbot, then extra ids found in the data', () => {
  const cats = chatbotCategories({ admissions: 12, career_services: 2 });
  assert.equal(cats.length, DEPARTMENTS.length + 1);
  assert.deepEqual(cats.map((c) => c.id), [...DEPARTMENTS.map((d) => d.id), 'career_services']);
  assert.equal(cats[0].count, 12);
  assert.equal(cats.at(-1)?.count, 2);
});

test('the chatbots are the main departments, and old chatbot ids still work', () => {
  assert.deepEqual(CHATBOTS.map((c) => c.id), DEPARTMENTS.map((d) => d.id));
  for (const id of ['admissions', 'financial_aid', 'advising', 'housing']) {
    assert.ok(CHATBOTS.some((c) => c.id === id), id);
  }
});
