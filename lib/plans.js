// Premium plan: shared constants and small helpers (safe to import anywhere).
//
// The REAL rules live in the database (supabase/migrations/20261105000000_phase6_premium.sql).
// This file only decides what to SHOW, so a number here can never unlock anything.

export const FREE_LIMITS = { aiPerHour: 3, aiPerDay: 5, aiQuizPerDay: 1 };
export const PREMIUM_LIMITS = { aiPerHour: 15, aiPerDay: 50, aiQuizPerDay: 5 };

export const GRANT_DAY_OPTIONS = [30, 90, 180, 365];

// What each plan includes, in plain words, for the pricing page.
export const FREE_FEATURES = [
  'Quizzes, flashcards and the question bank',
  'Strict Class recovery plans, always free',
  'Rewards, streaks and class competitions',
  'Messages with your teacher or students',
  'Free and school library books',
  `AI helper: ${FREE_LIMITS.aiPerHour} questions an hour, ${FREE_LIMITS.aiPerDay} a day, ${FREE_LIMITS.aiQuizPerDay} AI quiz a day`,
];

export const PREMIUM_FEATURES = [
  'Everything in Free',
  `More AI help: ${PREMIUM_LIMITS.aiPerHour} questions an hour, ${PREMIUM_LIMITS.aiPerDay} a day, ${PREMIUM_LIMITS.aiQuizPerDay} AI quizzes a day`,
  'Paid library books',
  'Class progress reports and topics to re-teach (for teachers, or for teachers at a Premium institution)',
];

// How to get Premium. There is no online payment yet, so the site owner says
// how to pay in their own words (set in .env.local, never hard-coded).
export function premiumInfo(env = process.env) {
  const clean = (value, max) => (typeof value === 'string' ? value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, max) : '');
  return {
    priceText: clean(env.PREMIUM_PRICE_TEXT, 120) || 'Ask the site owner for the current price.',
    payHow:
      clean(env.PREMIUM_PAY_INSTRUCTIONS, 400) ||
      'Pay the site owner, then send them the email you signed up with. They will switch Premium on for your account.',
  };
}

export function daysLeft(endsAt, now = Date.now()) {
  if (!endsAt) return 0;
  const ms = new Date(endsAt).getTime() - now;
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.ceil(ms / 86400000);
}

export const EXPIRY_WARNING_DAYS = 7;

// What to tell the person about their plan right now. Pure, so it is easy to test.
// plan: { isPremium, endsAt, lastEndedAt }. Returns null when there is nothing to say.
export function planNotice(plan, now = Date.now()) {
  if (plan?.isPremium) {
    const left = daysLeft(plan.endsAt, now);
    if (left > 0 && left <= EXPIRY_WARNING_DAYS) {
      return {
        tone: 'warning',
        text: `Your Premium ends in ${left} ${left === 1 ? 'day' : 'days'}. Ask the site owner to extend it if you want to keep it.`,
      };
    }
    return null;
  }
  if (plan?.lastEndedAt) {
    const ended = new Date(plan.lastEndedAt).getTime();
    if (Number.isFinite(ended) && ended <= now) {
      return { tone: 'info', text: 'Your Premium has ended. Everything free still works. You can get Premium again at any time.' };
    }
  }
  return null;
}

export function planErrorMessage(error) {
  const text = `${error?.code ?? ''} ${error?.message ?? ''}`;
  if (text.includes('NOT_ADMIN')) return 'Only an administrator can do this.';
  if (text.includes('USER_NOT_FOUND')) return 'No account uses that email address.';
  if (text.includes('INVALID_INPUT')) return 'Please check the email address and the number of days.';
  if (text.includes('NOT_FOUND')) return 'That person does not have an active Premium plan.';
  return 'Something went wrong. Please try again.';
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Checks the administrator's "give Premium" form.
export function validateGrant({ email, days, note }) {
  const errors = {};
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!cleanEmail || cleanEmail.length > 254 || !EMAIL.test(cleanEmail)) errors.email = 'Enter the email the person signed up with.';
  const n = Number(days);
  if (!Number.isInteger(n) || !GRANT_DAY_OPTIONS.includes(n)) errors.days = 'Choose how long Premium should last.';
  const cleanNote = typeof note === 'string' ? note.replace(/[\u0000-\u001F\u007F]/g, ' ').trim() : '';
  if (cleanNote.length > 200) errors.note = 'Keep the note under 200 characters.';
  return {
    ok: Object.keys(errors).length === 0,
    errors,
    data: { email: cleanEmail, days: n, note: cleanNote },
  };
}
