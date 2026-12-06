import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FREE_LIMITS,
  GRANT_DAY_OPTIONS,
  PREMIUM_LIMITS,
  daysLeft,
  planErrorMessage,
  premiumInfo,
  validateGrant,
} from '../lib/plans.js';
import { aiErrorMessage } from '../lib/ai.js';

test('free limits are lower than Premium limits', () => {
  assert.ok(FREE_LIMITS.aiPerHour < PREMIUM_LIMITS.aiPerHour);
  assert.ok(FREE_LIMITS.aiPerDay < PREMIUM_LIMITS.aiPerDay);
  assert.ok(FREE_LIMITS.aiQuizPerDay < PREMIUM_LIMITS.aiQuizPerDay);
});

test('shown limits match the database numbers', () => {
  assert.deepEqual(FREE_LIMITS, { aiPerHour: 3, aiPerDay: 5, aiQuizPerDay: 1 });
  assert.deepEqual(PREMIUM_LIMITS, { aiPerHour: 15, aiPerDay: 50, aiQuizPerDay: 5 });
});

test('grant form: accepts a valid email and listed day counts', () => {
  const r = validateGrant({ email: '  Student@Example.com ', days: '30', note: ' paid by M-Pesa ' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.data, { email: 'student@example.com', days: 30, note: 'paid by M-Pesa' });
  for (const d of GRANT_DAY_OPTIONS) assert.equal(validateGrant({ email: 'a@b.co', days: String(d), note: '' }).ok, true);
});

test('grant form: rejects bad emails, odd day counts and long notes', () => {
  assert.equal(validateGrant({ email: 'nope', days: '30', note: '' }).errors.email.length > 0, true);
  assert.equal(validateGrant({ email: '', days: '30', note: '' }).ok, false);
  assert.equal(validateGrant({ email: 'a@b.co', days: '7', note: '' }).errors.days.length > 0, true);
  assert.equal(validateGrant({ email: 'a@b.co', days: '9999', note: '' }).ok, false);
  assert.equal(validateGrant({ email: 'a@b.co', days: 'abc', note: '' }).ok, false);
  assert.equal(validateGrant({ email: 'a@b.co', days: '30', note: 'x'.repeat(201) }).errors.note.length > 0, true);
  assert.equal(validateGrant({}).ok, false);
});

test('daysLeft counts whole days and never goes negative', () => {
  const now = Date.parse('2026-12-01T00:00:00Z');
  assert.equal(daysLeft('2026-12-31T00:00:00Z', now), 30);
  assert.equal(daysLeft('2026-12-01T06:00:00Z', now), 1);
  assert.equal(daysLeft('2026-11-01T00:00:00Z', now), 0);
  assert.equal(daysLeft(null, now), 0);
  assert.equal(daysLeft('garbage', now), 0);
});

test('premiumInfo uses safe defaults and trims what the owner writes', () => {
  const none = premiumInfo({});
  assert.match(none.priceText, /Ask the site owner/);
  assert.match(none.payHow, /switch Premium on/);
  const set = premiumInfo({ PREMIUM_PRICE_TEXT: ' KES 100 \n a month ', PREMIUM_PAY_INSTRUCTIONS: 'Pay X' });
  assert.equal(set.priceText, 'KES 100   a month');
  assert.equal(set.payHow, 'Pay X');
  assert.ok(premiumInfo({ PREMIUM_PRICE_TEXT: 'x'.repeat(500) }).priceText.length <= 120);
});

test('plan errors are friendly', () => {
  assert.match(planErrorMessage({ message: 'USER_NOT_FOUND' }), /No account/);
  assert.match(planErrorMessage({ message: 'NOT_ADMIN' }), /administrator/);
  assert.match(planErrorMessage({ message: 'NOT_FOUND' }), /active Premium/);
  assert.match(planErrorMessage({ message: 'boom' }), /went wrong/);
});

test('free AI limit messages point to Premium without blaming the learner', () => {
  assert.match(aiErrorMessage({ message: 'AI_LIMIT_FREE_HOUR' }), /Premium/);
  assert.match(aiErrorMessage({ message: 'AI_LIMIT_FREE_DAY' }), /Premium/);
  assert.match(aiErrorMessage({ message: 'AI_LIMIT_HOUR' }), /this hour/);
  assert.match(aiErrorMessage({ message: 'AI_LIMIT_DAY' }), /tomorrow/);
});

test('planNotice warns in the last 7 days and says so after Premium ends', async () => {
  const { planNotice } = await import('../lib/plans.js');
  const now = Date.parse('2026-12-10T12:00:00Z');
  const day = 86400000;
  assert.equal(planNotice({ isPremium: true, endsAt: new Date(now + 30 * day).toISOString() }, now), null);
  assert.match(planNotice({ isPremium: true, endsAt: new Date(now + 3 * day).toISOString() }, now).text, /ends in 3 days/);
  assert.match(planNotice({ isPremium: true, endsAt: new Date(now + 0.2 * day).toISOString() }, now).text, /ends in 1 day\./);
  assert.match(planNotice({ isPremium: false, lastEndedAt: new Date(now - day).toISOString() }, now).text, /has ended/);
  assert.equal(planNotice({ isPremium: false, lastEndedAt: null }, now), null);
});
