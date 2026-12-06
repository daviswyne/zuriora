import test from 'node:test';
import assert from 'node:assert/strict';
import { ROLES, dashboardPath, isValidRole, safeRedirectPath } from '../lib/roles.js';

test('there are exactly four account types', () => {
  assert.deepEqual([...ROLES].sort(), ['institution', 'publisher', 'student', 'teacher']);
});

test('isValidRole only accepts the four roles', () => {
  for (const role of ROLES) assert.equal(isValidRole(role), true);
  for (const role of ['admin', '', null, undefined, 'STUDENT', ['student'], {}]) {
    assert.equal(isValidRole(role), false);
  }
});

test('dashboardPath maps each role to its own dashboard', () => {
  assert.equal(dashboardPath('student'), '/dashboard/student');
  assert.equal(dashboardPath('teacher'), '/dashboard/teacher');
  assert.equal(dashboardPath('institution'), '/dashboard/institution');
  assert.equal(dashboardPath('publisher'), '/dashboard/publisher');
  assert.equal(dashboardPath('admin'), '/dashboard');
});

test('safeRedirectPath keeps same-site paths', () => {
  assert.equal(safeRedirectPath('/dashboard/student'), '/dashboard/student');
  assert.equal(safeRedirectPath('/dashboard/profile?tab=1'), '/dashboard/profile?tab=1');
});

test('safeRedirectPath blocks open redirects', () => {
  const bad = [
    'https://evil.example',
    'http://evil.example/dashboard',
    '//evil.example',
    '/\\evil.example',
    '\\\\evil.example',
    'javascript:alert(1)',
    'dashboard',
    '',
    '/ok\nLocation: https://evil.example',
    `/${'a'.repeat(600)}`,
    null,
    undefined,
    42,
  ];
  for (const input of bad) {
    assert.equal(safeRedirectPath(input), '/dashboard', `should reject ${JSON.stringify(input)}`);
  }
  assert.equal(safeRedirectPath('https://evil.example', '/login'), '/login');
});
