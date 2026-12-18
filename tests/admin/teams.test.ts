import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTeamId, teamLabel, TICKET_TEAM, TEAMS } from '../../src/lib/teams';
import { hashInviteToken, inviteLink, newInviteToken } from '../../src/lib/team-access';

test('IT Office is a team and gets the ticket alerts', () => {
  assert.ok(TEAMS.some((t) => t.id === 'it_office' && t.label === 'IT Office'));
  assert.equal(TICKET_TEAM, 'it_office');
  assert.ok(isTeamId('it_office'));
  assert.ok(!isTeamId('superuser'));
  assert.ok(!isTeamId(null));
});

test('accounts without a team show as Admin', () => {
  assert.equal(teamLabel(null), 'Admin');
  assert.equal(teamLabel('it_office'), 'IT Office');
});

test('invite tokens are long, random, and only their hash is stored', () => {
  const a = newInviteToken();
  const b = newInviteToken();
  assert.notEqual(a, b);
  assert.ok(a.length >= 40);
  assert.match(hashInviteToken(a), /^[0-9a-f]{64}$/);
  assert.notEqual(hashInviteToken(a), a);
  assert.equal(hashInviteToken(a), hashInviteToken(a));
});

test('invite links point at the sign-up page', () => {
  assert.equal(inviteLink('https://x.app/', 'abc_-1'), 'https://x.app/register?invite=abc_-1');
});
