import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/tour.html', import.meta.url), 'utf8');

test('tour: the create-account button opens sign-up and there is a sign-in link', () => {
  assert.match(html, /class="cta[^"]*"[^>]*href="\/register"/);
  assert.match(html, /class="alt[^"]*"[^>]*href="\/login"/);
  assert.equal(html.includes('__REGISTER__') || html.includes('__NOTE__'), false);
});

test('tour: loads nothing from other websites (the site CSP would block it)', () => {
  assert.equal(/(src|href)="https?:\/\//.test(html), false);
  assert.equal(/@import|url\(http/.test(html), false);
});

test('tour: covers every audience and respects reduced motion', () => {
  for (const word of ['For students', 'For teachers', 'For schools', 'For publishers', 'KSEF']) assert.ok(html.includes(word), word);
  assert.ok(html.includes('prefers-reduced-motion'));
});
