import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENTS,
  ENCOURAGEMENTS,
  REPORT_REASONS,
  VERSES,
  VERSE_NOTE,
  communityErrorMessage,
  pickDaily,
  trimMessage,
} from '../lib/community.js';

const BANNED = /stupid|dumb|idiot|lazy|failure|pathetic|useless|worthless|punish|wrath|deserve|curse|sin\b/i;

test('daily encouragements never shame or blame', () => {
  assert.ok(ENCOURAGEMENTS.length >= 10);
  for (const m of ENCOURAGEMENTS) assert.doesNotMatch(m, BANNED, m);
});

test('Bible verses are encouraging, cited, and the note says marks are not a judgment from God', () => {
  assert.ok(VERSES.length >= 5);
  for (const v of VERSES) {
    assert.match(v.ref, /^[1-3]?\s?[A-Z][a-z]+ \d+:\d+$/);
    assert.ok(v.text.length > 20);
    assert.doesNotMatch(v.text, /grade|mark|exam|fail|punish/i);
  }
  assert.match(VERSE_NOTE, /not a punishment or a judgment from God/);
});

test('pickDaily is stable within a day and varies between people', () => {
  const day = new Date('2026-11-17T08:00:00Z');
  const later = new Date('2026-11-17T20:00:00Z');
  assert.equal(pickDaily(ENCOURAGEMENTS, day, 'u1'), pickDaily(ENCOURAGEMENTS, later, 'u1'));
  const picks = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((u) => pickDaily(ENCOURAGEMENTS, day, u)));
  assert.ok(picks.size > 1);
  assert.notEqual(pickDaily(ENCOURAGEMENTS, day, 'u1'), pickDaily(ENCOURAGEMENTS, new Date('2026-11-18T08:00:00Z'), 'u1'));
});

test('achievement keys match the database list', () => {
  assert.deepEqual(
    ACHIEVEMENTS.map((a) => a.key).sort(),
    ['comeback', 'first_quiz', 'perfect_score', 'quizzes_10', 'streak_3', 'streak_7'],
  );
});

test('report reasons match the database list', () => {
  assert.deepEqual(REPORT_REASONS.map((r) => r.value).sort(), ['harassment', 'inappropriate', 'other', 'spam', 'unsafe']);
});

test('trimMessage trims and caps length', () => {
  assert.equal(trimMessage('  hi  '), 'hi');
  assert.equal(trimMessage('x'.repeat(3000)).length, 2000);
  assert.equal(trimMessage(null), '');
});

test('communityErrorMessage maps codes and hides unknown errors', () => {
  assert.match(communityErrorMessage({ message: 'NOT_ALLOWED' }), /cannot message/);
  assert.match(communityErrorMessage({ message: 'BLOCKED' }), /blocked/);
  assert.equal(communityErrorMessage({ message: 'syntax error at "x"' }), 'Something went wrong. Please try again.');
});
