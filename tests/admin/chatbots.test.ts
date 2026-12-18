import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatbotCategories, chatbotLabel, currentChatbot, isChatbotId } from '../../src/lib/chatbots';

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
  assert.equal(chatbotLabel('financial_aid'), 'Financial Aid');
  assert.equal(chatbotLabel('career_services'), 'Career Services');
});

test('chatbotCategories lists every chatbot, then extra ids found in the data', () => {
  const cats = chatbotCategories({ admissions: 12, career_services: 2 });
  assert.deepEqual(
    cats.map((c) => [c.id, c.count]),
    [['admissions', 12], ['financial_aid', 0], ['advising', 0], ['housing', 0], ['career_services', 2]]
  );
});
