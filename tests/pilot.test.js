import test from 'node:test';
import assert from 'node:assert/strict';
import { normaliseRows, pilotCsv, summarizePilot } from '../lib/pilot.js';

const rows = [
  { label: 'S1', attempts: 8, first3: 45, last3: 80, change: 35, plans: 1, recovered: 1, baseline: 45, best_retest: 75 },
  { label: 'S2', attempts: 3, first3: null, last3: null, change: null, plans: 0, recovered: 0, baseline: null, best_retest: null },
  { label: 'S3', attempts: 7, first3: '60.0', last3: '50.0', change: '-10.0', plans: 1, recovered: 0, baseline: '55', best_retest: '65' },
];

test('summary: counts students and quizzes', () => {
  const s = summarizePilot(rows);
  assert.equal(s.students, 3);
  assert.equal(s.quizzes, 18);
});

test('summary: before and after only uses students with 6 or more quizzes', () => {
  const s = summarizePilot(rows);
  assert.equal(s.pairedStudents, 2);
  assert.equal(s.avgFirst3, 52.5);
  assert.equal(s.avgLast3, 65);
  assert.equal(s.avgChange, 12.5);
  assert.equal(s.improvedStudents, 1);
  assert.equal(s.improvedShare, 50);
});

test('summary: Strict Class numbers', () => {
  const s = summarizePilot(rows);
  assert.equal(s.strictPlans, 2);
  assert.equal(s.strictStudents, 2);
  assert.equal(s.strictRecovered, 1);
  assert.equal(s.avgBaseline, 50);
  assert.equal(s.avgBestRetest, 70);
});

test('summary: empty and bad input do not crash or invent numbers', () => {
  for (const input of [[], null, undefined, 'x', [{}]]) {
    const s = summarizePilot(input);
    assert.equal(s.avgChange, null);
    assert.equal(s.improvedShare, null);
    assert.equal(s.avgBaseline, null);
  }
  assert.equal(summarizePilot([]).students, 0);
});

test('csv: header, anonymous labels, blanks for missing values', () => {
  const csv = pilotCsv(rows);
  const lines = csv.trim().split('\r\n');
  assert.equal(lines[0], 'student,quizzes,first3_average,latest3_average,change,strict_plans,strict_recovered,baseline,best_retest');
  assert.equal(lines[1], 'S1,8,45,80,35,1,1,45,75');
  assert.equal(lines[2], 'S2,3,,,,0,0,,');
  assert.doesNotMatch(csv, /@/);
  assert.equal(normaliseRows(rows).length, 3);
});
