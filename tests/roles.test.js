import test from 'node:test';
import assert from 'node:assert/strict';
import { REQUESTABLE_ROLES, ROLES, dashboardPath, isRequestableRole, isValidRole, roleRequestErrorMessage, safeRedirectPath } from '../lib/roles.js';
import { validateRegistration, validateRoleDecision, validateRoleRequest } from '../lib/validation.js';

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

test('only teacher, institution and publisher can be requested', () => {
  assert.deepEqual([...REQUESTABLE_ROLES].sort(), ['institution', 'publisher', 'teacher']);
  for (const r of ['student', 'admin', '', null, undefined, 'Teacher', ['teacher']]) assert.equal(isRequestableRole(r), false);
});

const base = { fullName: 'Jane Doe', email: 'jane@example.com', password: 'abc12345', agree: 'on', guardian: 'on' };

test('a student can register with no school details', () => {
  assert.equal(validateRegistration({ ...base, role: 'student' }).ok, true);
});

test('asking for teacher, institution or publisher at sign-up needs a school or organisation', () => {
  for (const role of REQUESTABLE_ROLES) {
    const r = validateRegistration({ ...base, role });
    assert.equal(r.ok, false);
    assert.ok(r.errors.organisation);
    assert.equal(validateRegistration({ ...base, role, organisation: 'Kiambu Academy' }).ok, true);
  }
  assert.ok(validateRegistration({ ...base, role: 'teacher', organisation: 'x' }).errors.organisation);
});

test('phone numbers must look like phone numbers', () => {
  const ok = validateRegistration({ ...base, role: 'teacher', organisation: 'Kiambu Academy', phone: '+254 712 345 678' });
  assert.equal(ok.ok, true);
  const bad = validateRegistration({ ...base, role: 'teacher', organisation: 'Kiambu Academy', phone: 'call me maybe' });
  assert.ok(bad.errors.phone);
});

test('a role request validates the type, school, phone and note', () => {
  assert.equal(validateRoleRequest({ role: 'teacher', organisation: 'Kiambu Academy' }).ok, true);
  assert.ok(validateRoleRequest({ role: 'admin', organisation: 'Kiambu Academy' }).errors.role);
  assert.ok(validateRoleRequest({ role: 'student', organisation: 'Kiambu Academy' }).errors.role);
  assert.ok(validateRoleRequest({ role: 'teacher', organisation: '' }).errors.organisation);
  assert.ok(validateRoleRequest({ role: 'teacher', organisation: 'Kiambu Academy', note: 'x'.repeat(501) }).errors.note);
});

test('an administrator decision always needs a note', () => {
  assert.equal(validateRoleDecision({ decision: 'approve', note: '' }).ok, false);
  assert.equal(validateRoleDecision({ decision: 'approve', note: 'Called the school' }).ok, true);
  assert.equal(validateRoleDecision({ decision: 'reject', note: '' }).ok, false);
  assert.equal(validateRoleDecision({ decision: 'reject', note: 'Please send proof' }).ok, true);
  assert.equal(validateRoleDecision({ decision: 'make-admin', note: 'x' }).ok, false);
});

test('role request errors are friendly and never leak internals', () => {
  assert.match(roleRequestErrorMessage({ message: 'ALREADY_PENDING' }), /waiting for review/);
  assert.match(roleRequestErrorMessage({ message: 'HAS_STUDENT_LINKS' }), /leave first/);
  assert.equal(roleRequestErrorMessage({ message: 'permission denied for table x' }), 'Something went wrong. Please try again.');
});

test('proof link: only web addresses are accepted, and it is optional', async () => {
  const { validateRoleRequest } = await import('../lib/validation.js');
  const base = { role: 'teacher', organisation: 'Kiambu Academy', phone: '', note: '' };
  assert.equal(validateRoleRequest({ ...base, proof: '' }).ok, true);
  assert.equal(validateRoleRequest({ ...base, proof: 'https://school.example/staff' }).ok, true);
  assert.equal(validateRoleRequest({ ...base, proof: 'javascript:alert(1)' }).ok, false);
  assert.equal(validateRoleRequest({ ...base, proof: 'not a link' }).ok, false);
});

test('admin decision: approving also needs a note about how it was checked', async () => {
  const { validateRoleDecision } = await import('../lib/validation.js');
  assert.equal(validateRoleDecision({ decision: 'approve', note: '' }).ok, false);
  assert.equal(validateRoleDecision({ decision: 'approve', note: 'Called the school office' }).ok, true);
});

test('registration: the under-18 box is optional and carried through', () => {
  const base = { fullName: 'Amina Student', email: 'amina@example.com', password: 'Str0ng!Passw0rd', role: 'student', agree: 'on', guardian: 'on' };
  const a = validateRegistration({ ...base });
  assert.equal(a.ok, true);
  assert.equal(a.data.under18, false);
  const b = validateRegistration({ ...base, under18: 'on' });
  assert.equal(b.data.under18, true);
});
