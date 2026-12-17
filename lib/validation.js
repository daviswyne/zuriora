// Pure validation helpers used by every server action. They never throw and
// never touch the network, so they are easy to unit test.
import { isRequestableRole, isValidRole } from './roles.js';
import {
  ACCESS_TYPES,
  CURRENCIES,
  GRADES,
  LANGUAGES,
  SUBJECTS,
  isFileKind,
  parsePriceToCents,
  sanitizeSearchTerm,
} from './library.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const INSTITUTION_TYPES = [
  { value: 'school', label: 'School' },
  { value: 'college', label: 'College' },
  { value: 'university', label: 'University' },
  { value: 'training_center', label: 'Training centre' },
  { value: 'other', label: 'Other' },
];

function str(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function result(errors, data) {
  return { ok: Object.keys(errors).length === 0, errors, data };
}

function checkLength(errors, key, value, label, { min = 0, max }) {
  if (value.length < min) {
    errors[key] = min === 1 ? `${label} is required.` : `${label} must be at least ${min} characters.`;
  } else if (value.length > max) {
    errors[key] = `${label} must be ${max} characters or fewer.`;
  }
}

export function isValidEmail(email) {
  return typeof email === 'string' && email.length <= 254 && EMAIL_RE.test(email);
}

export function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

// Returns an error message, or null when the password is acceptable.
export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  if (password.length > 72) return 'Password must be 72 characters or fewer.';
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
}

export function validateRegistration(input) {
  const errors = {};
  const data = {
    fullName: str(input.fullName),
    email: str(input.email).toLowerCase(),
    password: typeof input.password === 'string' ? input.password : '',
    role: str(input.role),
    agree: input.agree === true || input.agree === 'on',
    guardian: input.guardian === true || input.guardian === 'on',
    under18: input.under18 === true || input.under18 === 'on',
    organisation: str(input.organisation),
    phone: str(input.phone),
    note: str(input.note),
    proof: str(input.proof),
  };
  checkLength(errors, 'fullName', data.fullName, 'Full name', { min: 2, max: 100 });
  if (!isValidEmail(data.email)) errors.email = 'Enter a valid email address.';
  const passwordError = validatePassword(data.password);
  if (passwordError) errors.password = passwordError;
  if (!isValidRole(data.role)) errors.role = 'Choose an account type.';
  // Teacher, institution and publisher are requests, not choices: say who and where, so an administrator can check.
  if (isRequestableRole(data.role)) Object.assign(errors, roleRequestErrors(data));
  if (!data.agree) errors.agree = 'Please agree to the Terms of Use and Privacy Policy to continue.';
  if (!data.guardian) errors.guardian = 'Please confirm this, or ask a parent or guardian first.';
  return result(errors, data);
}

const PROOF_RE = /^https?:\/\/[^\s]{4,290}$/i;
const PHONE_RE = /^[0-9+()\-\s]{7,30}$/;

function roleRequestErrors(data) {
  const errors = {};
  checkLength(errors, 'organisation', data.organisation, 'School or organisation', { min: 2, max: 150 });
  if (data.phone && !PHONE_RE.test(data.phone)) errors.phone = 'Enter a phone number with digits only (you may use + and spaces).';
  checkLength(errors, 'note', data.note, 'Note', { min: 0, max: 500 });
  if (data.proof && !PROOF_RE.test(data.proof)) errors.proof = 'Enter a web address that starts with https:// (or leave it empty).';
  return errors;
}

// A signed-in student asking for a teacher, institution or publisher account.
export function validateRoleRequest(input) {
  const errors = {};
  const data = {
    role: str(input.role),
    organisation: str(input.organisation),
    phone: str(input.phone),
    note: str(input.note),
    proof: str(input.proof),
  };
  if (!isRequestableRole(data.role)) errors.role = 'Choose Teacher, Institution or Publisher.';
  Object.assign(errors, roleRequestErrors(data));
  return result(errors, data);
}

export function validateRoleDecision(input) {
  const errors = {};
  const data = { decision: str(input.decision), note: str(input.note) };
  if (!['approve', 'reject'].includes(data.decision)) errors.decision = 'Choose approve or reject.';
  checkLength(errors, 'note', data.note, 'Reason', { min: 1, max: 300 });
  return result(errors, data);
}

export function validateLogin(input) {
  const errors = {};
  const data = {
    email: str(input.email).toLowerCase(),
    password: typeof input.password === 'string' ? input.password : '',
  };
  if (!isValidEmail(data.email)) errors.email = 'Enter a valid email address.';
  if (!data.password) errors.password = 'Enter your password.';
  return result(errors, data);
}

export function validateForgotPassword(input) {
  const errors = {};
  const data = { email: str(input.email).toLowerCase() };
  if (!isValidEmail(data.email)) errors.email = 'Enter a valid email address.';
  return result(errors, data);
}

export function validateResetPassword(input) {
  const errors = {};
  const data = {
    password: typeof input.password === 'string' ? input.password : '',
    confirmPassword: typeof input.confirmPassword === 'string' ? input.confirmPassword : '',
  };
  const passwordError = validatePassword(data.password);
  if (passwordError) errors.password = passwordError;
  else if (data.password !== data.confirmPassword) errors.confirmPassword = 'Passwords do not match.';
  return result(errors, data);
}

export function validateProfile(input) {
  const errors = {};
  const data = {
    fullName: str(input.fullName),
    gradeLevel: str(input.gradeLevel),
    country: str(input.country),
    bio: str(input.bio),
  };
  checkLength(errors, 'fullName', data.fullName, 'Full name', { min: 2, max: 100 });
  checkLength(errors, 'gradeLevel', data.gradeLevel, 'Grade level', { max: 40 });
  checkLength(errors, 'country', data.country, 'Country', { max: 60 });
  checkLength(errors, 'bio', data.bio, 'Bio', { max: 500 });
  return result(errors, data);
}

export function validateInstitution(input) {
  const errors = {};
  const data = {
    name: str(input.name),
    type: str(input.type),
    country: str(input.country),
    description: str(input.description),
  };
  checkLength(errors, 'name', data.name, 'Institution name', { min: 2, max: 120 });
  if (!INSTITUTION_TYPES.some((t) => t.value === data.type)) errors.type = 'Choose an institution type.';
  checkLength(errors, 'country', data.country, 'Country', { max: 60 });
  checkLength(errors, 'description', data.description, 'Description', { max: 1000 });
  return result(errors, data);
}

export function validatePublisher(input) {
  const errors = {};
  const data = {
    name: str(input.name),
    description: str(input.description),
    website: str(input.website),
    contactEmail: str(input.contactEmail).toLowerCase(),
  };
  checkLength(errors, 'name', data.name, 'Publisher name', { min: 2, max: 120 });
  checkLength(errors, 'description', data.description, 'Description', { max: 1000 });
  if (data.website) {
    let valid = false;
    try {
      const url = new URL(data.website);
      valid = (url.protocol === 'https:' || url.protocol === 'http:') && data.website.length <= 200;
    } catch {
      valid = false;
    }
    if (!valid) errors.website = 'Enter a full web address starting with https://';
  }
  if (data.contactEmail && !isValidEmail(data.contactEmail)) {
    errors.contactEmail = 'Enter a valid email address.';
  }
  return result(errors, data);
}

export function validateJoinCode(input) {
  const errors = {};
  const code = str(input.code).toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(code)) errors.code = 'Join codes are 8 letters and numbers.';
  return result(errors, { code });
}

// ---------------------------------------------------------------- Phase 2: library

function isChecked(value) {
  return value === 'on' || value === 'true' || value === true;
}

function normaliseIsbn(raw) {
  const compact = raw.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{13}$/.test(compact) || /^\d{9}[\dX]$/.test(compact)) return compact;
  return null;
}

// Fields a publisher fills in for a book. Files are uploaded separately.
export function validateBook(input) {
  const errors = {};
  const data = {
    title: str(input.title),
    author: str(input.author),
    description: str(input.description),
    gradeLevel: str(input.gradeLevel),
    subject: str(input.subject),
    topic: str(input.topic),
    language: str(input.language) || 'English',
    isbn: str(input.isbn),
    accessType: str(input.accessType) || 'free',
    price: str(input.price),
    currency: str(input.currency) || 'KES',
    copyrightHolder: str(input.copyrightHolder),
    rightsConfirmed: isChecked(input.rightsConfirmed),
  };

  checkLength(errors, 'title', data.title, 'Title', { min: 2, max: 200 });
  checkLength(errors, 'author', data.author, 'Author', { min: 2, max: 150 });
  checkLength(errors, 'description', data.description, 'Description', { max: 2000 });
  checkLength(errors, 'topic', data.topic, 'Topic', { max: 100 });
  checkLength(errors, 'copyrightHolder', data.copyrightHolder, 'Copyright holder', { max: 150 });

  if (!GRADES.includes(data.gradeLevel)) errors.gradeLevel = 'Choose a grade level.';
  if (!SUBJECTS.includes(data.subject)) errors.subject = 'Choose a subject.';
  if (!LANGUAGES.includes(data.language)) errors.language = 'Choose a language.';
  if (!CURRENCIES.includes(data.currency)) errors.currency = 'Choose a currency.';

  let isbn = null;
  if (data.isbn) {
    isbn = normaliseIsbn(data.isbn);
    if (!isbn) errors.isbn = 'An ISBN has 10 or 13 digits. Leave it empty if the book has none.';
  }

  if (!ACCESS_TYPES.some((a) => a.value === data.accessType)) {
    errors.accessType = 'Choose who can read this book.';
  }

  let priceCents = null;
  if (data.accessType === 'paid') {
    priceCents = parsePriceToCents(data.price);
    if (priceCents === null) errors.price = 'Enter a price greater than zero, for example 1500 or 1500.50.';
  }

  data.isbn = isbn ?? '';
  return { ...result(errors, data), priceCents };
}

export function validateReview(input) {
  const errors = {};
  const data = {
    decision: str(input.decision),
    note: str(input.note),
  };
  if (!['approve', 'reject'].includes(data.decision)) errors.decision = 'Choose approve or reject.';
  if (data.decision === 'reject' && data.note.length === 0) {
    errors.note = 'Write a short note so the publisher knows what to change.';
  }
  checkLength(errors, 'note', data.note, 'Note', { max: 1000 });
  return result(errors, data);
}

// Reads the library search form (URL query string). Unknown or tampered values
// are dropped instead of raising errors, so a bad link still shows the library.
export function parseLibraryFilters(input = {}) {
  const pick = (value) => (Array.isArray(value) ? value[0] : value);
  const q = sanitizeSearchTerm(pick(input.q));
  const grade = str(pick(input.grade));
  const subject = str(pick(input.subject));
  const access = str(pick(input.access));
  const publisher = str(pick(input.publisher));
  const pageNumber = Number.parseInt(str(pick(input.page)), 10);

  return {
    q,
    grade: GRADES.includes(grade) ? grade : '',
    subject: SUBJECTS.includes(subject) ? subject : '',
    access: ACCESS_TYPES.some((a) => a.value === access) ? access : '',
    publisher: isUuid(publisher) ? publisher : '',
    page: Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= 1000 ? pageNumber : 1,
  };
}

export function validateFileAttachment(input) {
  const errors = {};
  const data = {
    bookId: str(input?.bookId),
    kind: str(input?.kind),
    path: typeof input?.path === 'string' ? input.path : '',
  };
  if (!isUuid(data.bookId)) errors.bookId = 'Unknown book.';
  if (!isFileKind(data.kind)) errors.kind = 'Unknown file type.';
  if (!data.path) errors.path = 'Missing file.';
  return result(errors, data);
}
