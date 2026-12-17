// Unit tests for the library helpers and book validation. Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FILE_KINDS,
  buildStoragePath,
  canSubmit,
  formatPrice,
  isOwnBookPath,
  parsePriceToCents,
  sanitizeSearchTerm,
  submissionChecklist,
  workflowErrorMessage,
} from '../lib/library.js';
import { parseLibraryFilters, validateBook, validateFileAttachment, validateReview } from '../lib/validation.js';

const USER = 'a0000000-0000-4000-8000-000000000006';
const BOOK = 'b0000000-0000-4000-8000-000000000001';

const goodBook = {
  title: 'Mathematics Made Clear',
  author: 'J. Otieno',
  gradeLevel: 'Grade 9',
  subject: 'Mathematics',
  accessType: 'free',
};

test('prices: parses plain and formatted amounts into cents', () => {
  assert.equal(parsePriceToCents('1500'), 150000);
  assert.equal(parsePriceToCents('1,250.50'), 125050);
  assert.equal(parsePriceToCents(' 99.9 '), 9990);
});

test('prices: rejects zero, negatives, text and too many decimals', () => {
  for (const bad of ['0', '-5', 'abc', '1.234', '', '1e5', '12345678', null, undefined, 12]) {
    assert.equal(parsePriceToCents(bad), null, `should reject ${String(bad)}`);
  }
});

test('prices: formats for display', () => {
  assert.equal(formatPrice(150000, 'KES'), 'KES 1,500');
  assert.equal(formatPrice(125050, 'USD'), 'USD 1,250.50');
  assert.equal(formatPrice(null), '');
});

test('search: strips characters that could change a database filter', () => {
  assert.equal(sanitizeSearchTerm('maths,author.eq.x)(%_*"\'`;:\\'), 'maths author.eq.x');
  assert.equal(sanitizeSearchTerm('  many    spaces  '), 'many spaces');
  assert.equal(sanitizeSearchTerm('x'.repeat(200)).length, 60);
  assert.equal(sanitizeSearchTerm(undefined), '');
  assert.equal(sanitizeSearchTerm({ evil: true }), '');
});

test('filters: keeps valid values, drops tampered ones, defaults the page', () => {
  const ok = parseLibraryFilters({ q: 'algebra', grade: 'Grade 9', subject: 'Mathematics', access: 'free', page: '2' });
  assert.deepEqual(ok, { q: 'algebra', grade: 'Grade 9', subject: 'Mathematics', access: 'free', publisher: '', page: 2 });

  const bad = parseLibraryFilters({ grade: 'Grade 99', subject: '<script>', access: 'secret', publisher: 'not-a-uuid', page: '-4' });
  assert.deepEqual(bad, { q: '', grade: '', subject: '', access: '', publisher: '', page: 1 });

  assert.equal(parseLibraryFilters({ page: '999999' }).page, 1);
  assert.equal(parseLibraryFilters({ q: ['first', 'second'] }).q, 'first');
  assert.equal(parseLibraryFilters().page, 1);
});

test('storage paths: always start with the user id and book id', () => {
  const path = buildStoragePath(USER, BOOK, 'file', 'application/pdf', 'abc123');
  assert.equal(path, `${USER}/${BOOK}/file-abc123.pdf`);
  assert.equal(buildStoragePath(USER, BOOK, 'cover', 'image/png', 'x'), `${USER}/${BOOK}/cover-x.png`);
  assert.equal(buildStoragePath(USER, BOOK, 'file', 'image/png', 'x'), null, 'wrong type for kind');
  assert.equal(buildStoragePath(USER, BOOK, 'bogus', 'application/pdf', 'x'), null);
});

test('storage paths: rejects anything outside the caller\'s own book folder', () => {
  assert.equal(isOwnBookPath(`${USER}/${BOOK}/file-1.pdf`, USER, BOOK), true);
  const other = 'a0000000-0000-4000-8000-000000000009';
  for (const bad of [
    `${other}/${BOOK}/file-1.pdf`,
    `${USER}/${other}/file-1.pdf`,
    `${USER}/${BOOK}/../${other}/file.pdf`,
    `${USER}/${BOOK}//file.pdf`,
    `${USER}\\${BOOK}\\file.pdf`,
    `${USER}/${BOOK}/`,
    `/${USER}/${BOOK}/file.pdf`,
    '',
    null,
    `${USER}/${BOOK}/${'x'.repeat(400)}`,
  ]) {
    assert.equal(isOwnBookPath(bad, USER, BOOK), false, `should reject ${String(bad).slice(0, 60)}`);
  }
});

test('upload limits: match the storage bucket limits in the migration', () => {
  assert.equal(FILE_KINDS.file.maxBytes, 52428800);
  assert.equal(FILE_KINDS.file.bucket, 'book-files');
  assert.equal(FILE_KINDS.cover.bucket, 'book-assets');
  assert.deepEqual(FILE_KINDS.file.mimeTypes, ['application/pdf']);
});

test('book form: accepts a minimal valid free book', () => {
  const result = validateBook(goodBook);
  assert.equal(result.ok, true);
  assert.equal(result.priceCents, null);
  assert.equal(result.data.language, 'English');
  assert.equal(result.data.currency, 'KES');
});

test('book form: reports each problem next to its field', () => {
  const result = validateBook({ title: 'x', author: '', gradeLevel: 'Grade 99', subject: 'Cooking', accessType: 'free' });
  assert.equal(result.ok, false);
  for (const field of ['title', 'author', 'gradeLevel', 'subject']) assert.ok(result.errors[field], `missing error for ${field}`);
});

test('book form: paid books need a valid price; others ignore it', () => {
  assert.ok(validateBook({ ...goodBook, accessType: 'paid', price: '' }).errors.price);
  assert.ok(validateBook({ ...goodBook, accessType: 'paid', price: '0' }).errors.price);
  const paid = validateBook({ ...goodBook, accessType: 'paid', price: '1,500' });
  assert.equal(paid.ok, true);
  assert.equal(paid.priceCents, 150000);
  assert.equal(validateBook({ ...goodBook, accessType: 'free', price: '999' }).priceCents, null);
});

test('book form: ISBN is normalised or rejected', () => {
  assert.equal(validateBook({ ...goodBook, isbn: '978-0-306-40615-7' }).data.isbn, '9780306406157');
  assert.equal(validateBook({ ...goodBook, isbn: '0-306-40615-X' }).data.isbn, '030640615X');
  assert.ok(validateBook({ ...goodBook, isbn: '12345' }).errors.isbn);
  assert.equal(validateBook({ ...goodBook, isbn: '' }).ok, true);
});

test('book form: rejects unknown access types, languages and currencies', () => {
  assert.ok(validateBook({ ...goodBook, accessType: 'public' }).errors.accessType);
  assert.ok(validateBook({ ...goodBook, language: 'Klingon' }).errors.language);
  assert.ok(validateBook({ ...goodBook, currency: 'XXX' }).errors.currency);
});

test('book form: the rights checkbox is read from form values', () => {
  assert.equal(validateBook({ ...goodBook, rightsConfirmed: 'on' }).data.rightsConfirmed, true);
  assert.equal(validateBook({ ...goodBook }).data.rightsConfirmed, false);
});

test('review: rejecting needs a note, approving does not', () => {
  assert.equal(validateReview({ decision: 'approve' }).ok, true);
  assert.ok(validateReview({ decision: 'reject', note: '   ' }).errors.note);
  assert.equal(validateReview({ decision: 'reject', note: 'Clearer scan please' }).ok, true);
  assert.ok(validateReview({ decision: 'maybe' }).errors.decision);
  assert.ok(validateReview({ decision: 'reject', note: 'x'.repeat(1001) }).errors.note);
});

test('file attachment: needs a uuid, a known kind and a path', () => {
  assert.equal(validateFileAttachment({ bookId: BOOK, kind: 'file', path: 'p' }).ok, true);
  assert.equal(validateFileAttachment({ bookId: 'nope', kind: 'file', path: 'p' }).ok, false);
  assert.equal(validateFileAttachment({ bookId: BOOK, kind: 'constructor', path: 'p' }).ok, false);
  assert.equal(validateFileAttachment({ bookId: BOOK, kind: 'file', path: '' }).ok, false);
  assert.equal(validateFileAttachment(null).ok, false);
});

test('submission checklist and rules', () => {
  const complete = { status: 'draft', title: 'T', author: 'A', grade_level: 'G', subject: 'S', file_path: 'p', rights_confirmed: true, copyright_holder: 'Me' };
  assert.equal(canSubmit(complete), true);
  assert.equal(canSubmit({ ...complete, file_path: null }), false);
  assert.equal(canSubmit({ ...complete, rights_confirmed: false }), false);
  assert.equal(canSubmit({ ...complete, status: 'approved' }), false);
  assert.equal(canSubmit({ ...complete, status: 'rejected' }), true);
  assert.equal(submissionChecklist({}).every((item) => !item.done), true);
});

test('workflow errors: database codes become friendly messages', () => {
  assert.match(workflowErrorMessage({ message: 'MISSING_FILE' }), /Upload the full book/);
  assert.match(workflowErrorMessage({ message: 'NOT_ADMIN' }), /administrators/);
  assert.match(workflowErrorMessage({ message: 'OWN_BOOK' }), /own book/);
  assert.equal(workflowErrorMessage({ message: 'relation "x" does not exist at 10.0.0.5' }), 'Something went wrong. Please try again.');
  assert.equal(workflowErrorMessage(null), 'Something went wrong. Please try again.');
});
