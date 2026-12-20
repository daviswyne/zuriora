import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONFIRM_TYPES } from '../lib/authlink.js';

test('confirm page uses a button (POST) so email scanners cannot use up the token', () => {
  const page = readFileSync('app/auth/confirm/page.js', 'utf8');
  assert.match(page, /method="post"/);
  assert.match(page, /action="\/auth\/confirm\/verify"/);
  const route = readFileSync('app/auth/confirm/verify/route.js', 'utf8');
  assert.match(route, /export async function POST/);
  assert.doesNotMatch(route, /export async function GET/);
});

test('only known token types are accepted', () => {
  assert.ok(CONFIRM_TYPES.includes('recovery'));
  assert.ok(CONFIRM_TYPES.includes('email'));
  assert.ok(!CONFIRM_TYPES.includes('admin'));
});
