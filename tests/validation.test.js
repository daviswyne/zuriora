// Unit tests for the pure validation logic. Run with: npm test
// Uses Node's built-in test runner, so no extra packages are needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isUuid,
  isValidEmail,
  validateForgotPassword,
  validateInstitution,
  validateJoinCode,
  validateLogin,
  validatePassword,
  validateProfile,
  validatePublisher,
  validateRegistration,
  validateResetPassword,
} from '../lib/validation.js';

const goodRegistration = {
  fullName: 'Amina Wanjiru',
  email: 'Amina@Example.com ',
  password: 'sunshine42',
  role: 'student',
  agree: 'on',
  guardian: 'on',
};

test('registration: accepts valid input and normalises the email', () => {
  const result = validateRegistration(goodRegistration);
  assert.equal(result.ok, true);
  assert.equal(result.data.email, 'amina@example.com');
  assert.equal(result.data.fullName, 'Amina Wanjiru');
});

test('registration: rejects an unknown or privileged role', () => {
  for (const role of ['admin', 'superuser', '', undefined, null, 'Student']) {
    const result = validateRegistration({ ...goodRegistration, role });
    assert.equal(result.ok, false, `role ${String(role)} should be rejected`);
    assert.ok(result.errors.role);
  }
});

test('registration: accepts all four real roles (the last three also name a school or organisation)', () => {
  for (const role of ['student', 'teacher', 'institution', 'publisher']) {
    assert.equal(validateRegistration({ ...goodRegistration, role, organisation: 'Kiambu Academy' }).ok, true);
  }
  for (const role of ['teacher', 'institution', 'publisher']) {
    assert.equal(validateRegistration({ ...goodRegistration, role }).ok, false);
  }
});

test('registration: rejects bad names and emails', () => {
  assert.ok(validateRegistration({ ...goodRegistration, fullName: 'A' }).errors.fullName);
  assert.ok(validateRegistration({ ...goodRegistration, fullName: 'x'.repeat(101) }).errors.fullName);
  assert.ok(validateRegistration({ ...goodRegistration, email: 'not-an-email' }).errors.email);
  assert.ok(validateRegistration({ ...goodRegistration, email: 'a@b' }).errors.email);
  assert.ok(validateRegistration({ ...goodRegistration, email: `${'a'.repeat(250)}@x.com` }).errors.email);
});

test('registration: handles non-string input without throwing', () => {
  const result = validateRegistration({ fullName: null, email: 42, password: {}, role: [] });
  assert.equal(result.ok, false);
  assert.ok(result.errors.fullName && result.errors.email && result.errors.password && result.errors.role);
});

test('registration: consent boxes are required', () => {
  assert.ok(validateRegistration({ ...goodRegistration, agree: undefined }).errors.agree);
  assert.ok(validateRegistration({ ...goodRegistration, agree: 'off' }).errors.agree);
  assert.ok(validateRegistration({ ...goodRegistration, guardian: null }).errors.guardian);
  assert.equal(validateRegistration({ ...goodRegistration, agree: true, guardian: true }).ok, true);
});

test('password rules', () => {
  assert.equal(validatePassword('sunshine42'), null);
  assert.ok(validatePassword('short1'));
  assert.ok(validatePassword('onlyletters'));
  assert.ok(validatePassword('12345678'));
  assert.ok(validatePassword(`a1${'x'.repeat(71)}`), 'longer than 72 characters is rejected');
  assert.ok(validatePassword(undefined));
});

test('login: requires a valid email and a password', () => {
  assert.equal(validateLogin({ email: 'a@b.co', password: 'x' }).ok, true);
  assert.ok(validateLogin({ email: 'bad', password: 'x' }).errors.email);
  assert.ok(validateLogin({ email: 'a@b.co', password: '' }).errors.password);
});

test('forgot password: validates email only', () => {
  assert.equal(validateForgotPassword({ email: 'a@b.co' }).ok, true);
  assert.equal(validateForgotPassword({ email: '' }).ok, false);
});

test('reset password: checks strength then confirmation', () => {
  assert.equal(validateResetPassword({ password: 'newpass123', confirmPassword: 'newpass123' }).ok, true);
  assert.ok(validateResetPassword({ password: 'newpass123', confirmPassword: 'different1' }).errors.confirmPassword);
  assert.ok(validateResetPassword({ password: 'weak', confirmPassword: 'weak' }).errors.password);
});

test('profile: enforces length limits and trims', () => {
  const ok = validateProfile({ fullName: '  Amina W  ', gradeLevel: 'Grade 9', country: 'Kenya', bio: 'Hi' });
  assert.equal(ok.ok, true);
  assert.equal(ok.data.fullName, 'Amina W');
  assert.ok(validateProfile({ fullName: 'A', gradeLevel: '', country: '', bio: '' }).errors.fullName);
  assert.ok(validateProfile({ fullName: 'Amina', gradeLevel: '', country: '', bio: 'x'.repeat(501) }).errors.bio);
  assert.ok(validateProfile({ fullName: 'Amina', gradeLevel: 'x'.repeat(41), country: '', bio: '' }).errors.gradeLevel);
});

test('institution: requires a name and a known type', () => {
  assert.equal(validateInstitution({ name: 'Demo Hills', type: 'school', country: '', description: '' }).ok, true);
  assert.ok(validateInstitution({ name: 'D', type: 'school' }).errors.name);
  assert.ok(validateInstitution({ name: 'Demo Hills', type: 'casino' }).errors.type);
  assert.ok(validateInstitution({ name: 'Demo Hills', type: 'school', description: 'x'.repeat(1001) }).errors.description);
});

test('publisher: website must be http(s), email must be valid, both optional', () => {
  assert.equal(validatePublisher({ name: 'Savanna Press' }).ok, true);
  assert.equal(validatePublisher({ name: 'Savanna Press', website: 'https://example.com', contactEmail: 'a@b.co' }).ok, true);
  assert.ok(validatePublisher({ name: 'Savanna Press', website: 'javascript:alert(1)' }).errors.website);
  assert.ok(validatePublisher({ name: 'Savanna Press', website: 'ftp://example.com' }).errors.website);
  assert.ok(validatePublisher({ name: 'Savanna Press', website: 'not a url' }).errors.website);
  assert.ok(validatePublisher({ name: 'Savanna Press', contactEmail: 'nope' }).errors.contactEmail);
  assert.ok(validatePublisher({ name: 'S' }).errors.name);
});

test('join code: 8 letters or digits, case-insensitive', () => {
  assert.equal(validateJoinCode({ code: ' a1b2c3d4 ' }).data.code, 'A1B2C3D4');
  assert.equal(validateJoinCode({ code: 'A1B2C3D4' }).ok, true);
  for (const code of ['', 'A1B2C3D', 'A1B2C3D45', 'A1B2-3D4', null, undefined]) {
    assert.equal(validateJoinCode({ code }).ok, false, `code ${String(code)} should be rejected`);
  }
});

test('uuid and email helpers', () => {
  assert.equal(isUuid('123e4567-e89b-12d3-a456-426614174000'), true);
  assert.equal(isUuid('123e4567'), false);
  assert.equal(isUuid("'; drop table profiles; --"), false);
  assert.equal(isUuid(undefined), false);
  assert.equal(isValidEmail('a@b.co'), true);
  assert.equal(isValidEmail('a b@c.co'), false);
});
