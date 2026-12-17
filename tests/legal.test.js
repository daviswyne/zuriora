import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEGAL, LEGAL_LINKS } from '../lib/legal.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('every legal link has a page', () => {
  for (const link of LEGAL_LINKS) {
    assert.ok(existsSync(path.join(root, 'app', link.href.slice(1), 'page.js')), `missing page for ${link.href}`);
  }
});

test('the footer is in the root layout', () => {
  assert.match(readFileSync(path.join(root, 'app', 'layout.js'), 'utf8'), /<LegalFooter \/>/);
});

test('the register page links to the legal pages and asks for consent', () => {
  const page = readFileSync(path.join(root, 'app', '(auth)', 'register', 'page.js'), 'utf8');
  for (const href of ['/terms', '/privacy', '/acceptable-use']) assert.ok(page.includes(href));
  assert.ok(page.includes("name: 'agree'") && page.includes("name: 'guardian'"));
});

test('the privacy page does not claim we store AI question text', () => {
  const privacy = readFileSync(path.join(root, 'app', 'privacy', 'page.js'), 'utf8');
  assert.match(privacy, /not the text of your questions/);
});

// Reminder test: it reports (does not fail) while the owner has not filled in their details.
test('owner details status', (t) => {
  const open = Object.entries(LEGAL).filter(([, v]) => typeof v === 'string' && /\[[A-Z ,]+\]/.test(v)).map(([k]) => k);
  t.diagnostic(open.length ? `Fill in lib/legal.js before real users sign up: ${open.join(', ')}` : 'lib/legal.js is filled in');
  assert.ok(true);
});

test('disclaimer and contact pages exist and the footer links the disclaimer', () => {
  for (const p of ['disclaimer', 'contact']) assert.ok(existsSync(path.join(root, 'app', p, 'page.js')));
  assert.match(readFileSync(path.join(root, 'components', 'LegalFooter.js'), 'utf8'), /\/disclaimer/);
});

test('demo mode is off unless explicitly allowed', async () => {
  const { isDemoMode } = await import('../lib/env.js');
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.ZURIORA_ALLOW_DEMO;
  assert.equal(isDemoMode(), false);
});
