import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashInviteToken, INVITE_DAYS, inviteLink, newInviteToken } from '../../src/lib/team-access';

test('invite tokens are long, random, and only their hash is stored', () => {
  const a = newInviteToken();
  const b = newInviteToken();
  assert.notEqual(a, b);
  assert.ok(a.length >= 40);
  assert.match(hashInviteToken(a), /^[0-9a-f]{64}$/);
  assert.notEqual(hashInviteToken(a), a);
  assert.equal(hashInviteToken(a), hashInviteToken(a));
});

test('invite links point at the sign-up page and last a week', () => {
  assert.equal(inviteLink('https://x.app/', 'abc_-1'), 'https://x.app/register?invite=abc_-1');
  assert.equal(INVITE_DAYS, 7);
});
