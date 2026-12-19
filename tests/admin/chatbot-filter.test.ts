import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatbotFilter } from '../../src/lib/chatbot-filter';

test('no chatbot chosen: no parameters and an always-true condition', () => {
  for (const v of [null, undefined, '', 'Bad Value!', "x' OR 1=1"]) {
    const f = chatbotFilter(v);
    assert.equal(f.chatbot, null);
    assert.deepEqual(f.params, []);
    assert.equal(f.inChatbot('cm.conversation_id'), 'TRUE');
  }
});

test('a chatbot chosen: its id is $1, never pasted into the SQL', () => {
  const f = chatbotFilter('financial_aid');
  assert.equal(f.chatbot, 'financial_aid');
  assert.deepEqual(f.params, ['financial_aid']);
  const sql = f.inChatbot('h.conversation_id');
  assert.equal(sql, 'h.conversation_id IN (SELECT id FROM conversations WHERE chatbot = $1)');
  assert.ok(!sql.includes('financial_aid'));
});
