export const ROLES = ['student', 'teacher', 'institution', 'publisher'];

export const ROLE_LABELS = {
  student: 'Student',
  teacher: 'Teacher',
  institution: 'Institution',
  publisher: 'Publisher',
};

export const ROLE_DESCRIPTIONS = {
  student: 'Learn with digital textbooks, quizzes, flashcards and AI help.',
  teacher: 'Run classes, set work and see where students need support.',
  institution: 'Manage your school, its teachers, students and reports.',
  publisher: 'Publish textbooks and reach schools and learners.',
};

// Only these can be asked for. Nobody can pick them for themselves: an administrator approves each request.
export const REQUESTABLE_ROLES = ['teacher', 'institution', 'publisher'];

export function isRequestableRole(role) {
  return typeof role === 'string' && REQUESTABLE_ROLES.includes(role);
}

export function roleRequestErrorMessage(error) {
  const text = `${error?.message ?? ''}`;
  const known = {
    ALREADY_PENDING: 'You already have a request waiting for review.',
    WRONG_ROLE: 'Only student accounts can ask for another account type.',
    RATE_LIMIT: 'You have made several requests recently. Please wait before asking again.',
    INVALID_INPUT: 'Please check the school or organisation name and the phone number, then try again.',
    NOT_AUTHENTICATED: 'Your session has expired. Please sign in again.',
    NOT_ADMIN: 'Only administrators can do that.',
    NOT_ALLOWED: 'You cannot decide your own request.',
    NOT_FOUND: 'We could not find that request.',
    WRONG_STATUS: 'That request was already decided.',
    NOTE_REQUIRED: 'Please write a short reason, so the person knows what to fix.',
    NOTE_TOO_LONG: 'Keep the reason under 300 characters.',
    HAS_STUDENT_LINKS: 'This person is still in a class or an institution as a student. Ask them to leave first, then approve.',
  };
  for (const [code, message] of Object.entries(known)) if (text.includes(code)) return message;
  return 'Something went wrong. Please try again.';
}

export function isValidRole(role) {
  return typeof role === 'string' && ROLES.includes(role);
}

export function dashboardPath(role) {
  return isValidRole(role) ? `/dashboard/${role}` : '/dashboard';
}

// Only allow redirects to paths inside this site (prevents open redirects).
export function safeRedirectPath(input, fallback = '/dashboard') {
  if (typeof input !== 'string' || input.length === 0 || input.length > 500) return fallback;
  if (!input.startsWith('/')) return fallback;
  if (input.startsWith('//') || input.includes('\\')) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(input)) return fallback;
  return input;
}
