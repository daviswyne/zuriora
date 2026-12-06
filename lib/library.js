// Pure helpers and constants for the digital library (no framework imports, so
// they can be unit tested and used in both server and browser code).

export const GRADES = [
  'Early years',
  'Grade 1',
  'Grade 2',
  'Grade 3',
  'Grade 4',
  'Grade 5',
  'Grade 6',
  'Grade 7',
  'Grade 8',
  'Grade 9',
  'Grade 10',
  'Grade 11',
  'Grade 12',
  'College / University',
  'Teacher resource',
];

export const SUBJECTS = [
  'Mathematics',
  'English',
  'Kiswahili',
  'Science',
  'Biology',
  'Chemistry',
  'Physics',
  'Computer Studies',
  'History',
  'Geography',
  'Business Studies',
  'Religious Education',
  'Agriculture',
  'Home Science',
  'Arts and Music',
  'Languages',
  'Other',
];

export const LANGUAGES = ['English', 'Kiswahili', 'French', 'Arabic', 'Other'];

export const CURRENCIES = ['KES', 'USD', 'EUR', 'GBP'];

export const ACCESS_TYPES = [
  { value: 'free', label: 'Free', help: 'Every signed-in learner can read the full book.' },
  {
    value: 'restricted',
    label: 'Institution members only',
    help: 'Only students and teachers of a joined institution, and institution owners, can read the full book.',
  },
  {
    value: 'paid',
    label: 'Paid',
    help: 'Readers see the description and free preview. Purchases are not switched on yet, so the full file stays private for now.',
  },
];

export const BOOK_STATUS = {
  draft: { label: 'Draft', tone: 'slate' },
  submitted: { label: 'Waiting for review', tone: 'amber' },
  approved: { label: 'Published', tone: 'green' },
  rejected: { label: 'Changes requested', tone: 'amber' },
};

export const PAGE_SIZE = 12;

// Upload limits. The storage buckets enforce the same limits on the server.
export const MAX_BOOK_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_PREVIEW_BYTES = 10 * 1024 * 1024;
export const MAX_COVER_BYTES = 5 * 1024 * 1024;

export const FILE_KINDS = {
  file: {
    bucket: 'book-files',
    column: 'file_path',
    label: 'Full book (PDF)',
    mimeTypes: ['application/pdf'],
    extensions: { 'application/pdf': 'pdf' },
    maxBytes: MAX_BOOK_FILE_BYTES,
  },
  preview: {
    bucket: 'book-assets',
    column: 'preview_path',
    label: 'Free preview (PDF)',
    mimeTypes: ['application/pdf'],
    extensions: { 'application/pdf': 'pdf' },
    maxBytes: MAX_PREVIEW_BYTES,
  },
  cover: {
    bucket: 'book-assets',
    column: 'cover_path',
    label: 'Cover image (JPG, PNG or WebP)',
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    extensions: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' },
    maxBytes: MAX_COVER_BYTES,
  },
};

export function isFileKind(kind) {
  return typeof kind === 'string' && Object.prototype.hasOwnProperty.call(FILE_KINDS, kind);
}

// Where an upload goes. The first folder MUST be the user's own id: the storage
// policies and a database constraint both depend on it.
export function buildStoragePath(userId, bookId, kind, mimeType, random) {
  const spec = FILE_KINDS[kind];
  const ext = spec?.extensions[mimeType];
  if (!spec || !ext) return null;
  return `${userId}/${bookId}/${kind}-${random}.${ext}`;
}

// Is `path` a path this user may attach to this book?
export function isOwnBookPath(path, userId, bookId) {
  if (typeof path !== 'string' || path.length > 300) return false;
  if (path.includes('..') || path.includes('\\') || path.includes('//')) return false;
  return path.startsWith(`${userId}/${bookId}/`) && path.length > `${userId}/${bookId}/`.length;
}

export function formatPrice(cents, currency = 'KES') {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return '';
  const major = cents / 100;
  const text = major.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(major) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${currency} ${text}`;
}

// Turns "1,250.50" or "1250" into 125050 cents. Returns null if not a valid price.
export function parsePriceToCents(input) {
  if (typeof input !== 'string') return null;
  const cleaned = input.trim().replace(/,/g, '');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(parseFloat(cleaned) * 100);
  return cents >= 1 && cents <= 100000000 ? cents : null;
}

// Search text goes into a database filter string, so strip every character that
// has a meaning there (commas, parentheses, wildcards, quotes, backslashes).
export function sanitizeSearchTerm(input) {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[,()%_*\\"'`;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

export function accessSummary(book) {
  switch (book.access_type) {
    case 'free':
      return 'Free to read';
    case 'restricted':
      return 'Institution members only';
    case 'paid':
      return book.price_cents ? `Paid · ${formatPrice(book.price_cents, book.currency)}` : 'Paid';
    default:
      return '';
  }
}

// What is still missing before a draft can be sent for review?
export function submissionChecklist(book) {
  return [
    { label: 'Title, author, grade and subject filled in', done: Boolean(book.title && book.author && book.grade_level && book.subject) },
    { label: 'Full book PDF uploaded', done: Boolean(book.file_path) },
    { label: 'Copyright holder named and rights confirmed', done: Boolean(book.rights_confirmed && book.copyright_holder) },
  ];
}

export function canSubmit(book) {
  return ['draft', 'rejected'].includes(book.status) && submissionChecklist(book).every((item) => item.done);
}

export function isEditable(book) {
  return ['draft', 'rejected'].includes(book.status);
}

// Plain-language messages for the codes raised by the database functions.
export function workflowErrorMessage(error) {
  const text = `${error?.message ?? ''}`;
  const known = {
    NOT_FOUND: 'We could not find that book.',
    WRONG_STATUS: 'That is not possible while the book is in its current state.',
    MISSING_FILE: 'Upload the full book PDF before submitting.',
    RIGHTS_NOT_CONFIRMED: 'Name the copyright holder and confirm you have the rights to publish this book.',
    NOT_ADMIN: 'Only administrators can do that.',
    OWN_BOOK: 'You cannot review your own book.',
    NOTE_REQUIRED: 'Please write a note explaining what needs to change.',
    NOTE_TOO_LONG: 'The note must be 1000 characters or fewer.',
  };
  for (const [code, message] of Object.entries(known)) {
    if (text.includes(code)) return message;
  }
  return 'Something went wrong. Please try again.';
}
