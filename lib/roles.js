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
