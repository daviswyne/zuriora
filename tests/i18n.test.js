import test from 'node:test';
import assert from 'node:assert/strict';
import { DICTIONARIES, LANGS, normaliseLang, tr } from '../lib/i18n.js';

test('English and Kiswahili have exactly the same keys, none empty', () => {
  const en = Object.keys(DICTIONARIES.en).sort();
  const sw = Object.keys(DICTIONARIES.sw).sort();
  assert.deepEqual(sw, en);
  for (const lang of LANGS) for (const [k, v] of Object.entries(DICTIONARIES[lang])) assert.ok(typeof v === 'string' && v.trim(), `${lang}.${k} is empty`);
});

test('language values are cleaned and fall back to English', () => {
  assert.equal(normaliseLang('sw'), 'sw');
  for (const bad of ['fr', '', null, undefined, 'SW', '../x']) assert.equal(normaliseLang(bad), 'en');
  assert.equal(tr('sw', 'nav.library'), 'Maktaba');
  assert.equal(tr('en', 'nav.library'), 'Library');
  assert.equal(tr('xx', 'nav.library'), 'Library');
  assert.equal(tr('sw', 'does.not.exist'), 'does.not.exist');
});

test('the language switch only ever returns to a local path', async () => {
  const { safeRedirectPath } = await import('../lib/roles.js');
  assert.equal(safeRedirectPath('https://evil.test', '/'), '/');
  assert.equal(safeRedirectPath('//evil.test', '/'), '/');
  assert.equal(safeRedirectPath('/login', '/'), '/login');
});
