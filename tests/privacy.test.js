import test from 'node:test';
import assert from 'node:assert/strict';
import { DELETE_WORD, accountErrorMessage, validateDeleteConfirm } from '../lib/privacy.js';

test('deleting needs the exact word', () => {
  assert.equal(validateDeleteConfirm('DELETE').ok, true);
  assert.equal(validateDeleteConfirm('  DELETE ').ok, true);
  for (const bad of ['delete', 'Delete', '', null, undefined, 'DELETE ME', 123]) assert.equal(validateDeleteConfirm(bad).ok, false);
  assert.match(validateDeleteConfirm('x').error, new RegExp(DELETE_WORD));
});

test('database refusals become kind messages', () => {
  assert.match(accountErrorMessage({ message: 'ADMIN_ACCOUNT' }), /Administrator/);
  assert.match(accountErrorMessage({ message: 'CONTACT_SUPPORT' }), /contact support/);
  assert.match(accountErrorMessage({ message: 'HAS_CLASSES' }), /classes/);
  assert.match(accountErrorMessage({ message: 'something odd' }), /could not delete/);
});
