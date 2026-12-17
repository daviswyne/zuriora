import test from 'node:test';
import assert from 'node:assert/strict';
import { JSS_CATEGORIES, RUBRIC, RUBRIC_MAX, RUBRIC_TOTAL, SECTIONS, SENIOR_CATEGORIES, parseScores, scoreTotal, validateProject } from '../lib/ksef.js';

test('score sheet adds up to 80 marks (30 + 15 + 35)', () => {
  assert.equal(RUBRIC_TOTAL, 80);
  const part = (p) => RUBRIC.find((r) => r.part === p).items.reduce((a, [, , m]) => a + m, 0);
  assert.deepEqual([part('A'), part('B'), part('C')], [30, 15, 35]);
  assert.equal(Object.keys(RUBRIC_MAX).length, 38);
});

test('categories: 6 for JSS, 18 for senior school; report has 11 sections', () => {
  assert.equal(JSS_CATEGORIES.length, 6);
  assert.equal(SENIOR_CATEGORIES.length, 18);
  assert.equal(SECTIONS.length, 11);
});

test('project validation', () => {
  assert.equal(validateProject({ title: 'Solar dryer', level: 'senior', category: 'Physics' }).ok, true);
  assert.equal(validateProject({ title: 'ab', level: 'senior', category: 'Physics' }).ok, false);
  assert.equal(validateProject({ title: 'Solar dryer', level: 'jss', category: 'Physics' }).ok, false); // Physics is a senior category
  assert.equal(validateProject({ title: 'Solar dryer', level: 'college', category: 'Physics' }).ok, false);
});

test('score parsing refuses out-of-range and fractional marks', () => {
  const fd = (o) => ({ get: (k) => (k in o ? o[k] : null) });
  assert.deepEqual(parseScores(fd({ s_A1: '2', s_C9: '7', s_B1: '' })).scores, { A1: 2, C9: 7 });
  assert.ok(parseScores(fd({ s_A1: '3' })).error);
  assert.ok(parseScores(fd({ s_A1: '1.5' })).error);
  assert.ok(parseScores(fd({ s_A1: '-1' })).error);
  assert.equal(scoreTotal({ A1: 2, C9: 7, Z9: 50 }), 9);
});
