// Pure helpers for messaging, points, achievements and daily motivation
// (no framework imports, so they can be unit tested).

export const ACHIEVEMENTS = [
  { key: 'first_quiz', title: 'First steps', description: 'Finished your first quiz.' },
  { key: 'quizzes_10', title: 'Getting serious', description: 'Finished 10 quizzes.' },
  { key: 'perfect_score', title: 'Perfect score', description: 'Scored 100% on a quiz of 3 or more questions.' },
  { key: 'streak_3', title: 'Three days running', description: 'Did a quiz on 3 days in a row.' },
  { key: 'streak_7', title: 'A full week', description: 'Did a quiz on 7 days in a row.' },
  { key: 'comeback', title: 'Comeback', description: 'Finished Strict Class by passing the retest.' },
];

export const REPORT_REASONS = [
  { value: 'harassment', label: 'Bullying or harassment' },
  { value: 'inappropriate', label: 'Inappropriate or off-topic' },
  { value: 'unsafe', label: 'Makes me feel unsafe' },
  { value: 'spam', label: 'Spam' },
  { value: 'other', label: 'Something else' },
];

export const MAX_MESSAGE_LENGTH = 2000;

export function communityErrorMessage(error) {
  const text = `${error?.message ?? ''}`;
  const known = {
    NOT_ALLOWED: 'You cannot message that person. Messaging is only for teachers, their students and their institution.',
    BLOCKED: 'This conversation is blocked, so no new messages can be sent.',
    RATE_LIMIT: 'You are sending messages very quickly. Please wait a few minutes.',
    EMPTY_MESSAGE: 'Write a message first.',
    MESSAGE_TOO_LONG: `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`,
    ALREADY_REPORTED: 'You have already reported that message. Thank you, we will look at it.',
    NOT_FOUND: 'We could not find that. It may not be available to you.',
    NOT_ADMIN: 'Only administrators can do that.',
    INVALID_DATES: 'Choose an end date after the start date, at most 60 days later.',
    LIMIT_REACHED: 'This class already has 5 competitions running. Wait for one to end.',
    INVALID_INPUT: 'Please check what you entered and try again.',
  };
  for (const [code, message] of Object.entries(known)) {
    if (text.includes(code)) return message;
  }
  return 'Something went wrong. Please try again.';
}

// ---------------------------------------------------------------- daily motivation
// Messages are encouraging and never shame anyone for their marks. They say nothing about
// grades being a punishment, a sign of worth, or a judgment from anyone.
export const ENCOURAGEMENTS = [
  'Small steps every day add up to big progress. Start with one question.',
  'Making a mistake is how learning happens. Check the explanation and try again.',
  'You do not have to understand everything today. Understand one more thing than yesterday.',
  'A short, focused session beats a long, tired one. Ten good minutes is a great start.',
  'Your marks show where you are now, not who you are. Keep going.',
  'Ask for help early. Teachers are glad when you ask.',
  'Review what you got wrong. That is where the fastest improvement is hiding.',
  'Rest is part of learning. Sleep helps your brain keep what you studied.',
  'Try explaining a topic out loud, as if teaching a friend. It shows what you really know.',
  'Progress is not always a straight line. Keep showing up.',
  'Today is a fresh chance. One quiz, one flashcard deck, one step.',
  'Be patient with yourself. Hard things take more than one try.',
  'Celebrate what improved this week, even if it is small.',
  'Curiosity is a strength. Wonder about something and look it up.',
  'You are allowed to be a beginner at something. Everyone starts there.',
];

// Optional. Only shown to people who switch it on. King James Version (public domain).
// A verse is encouragement, never a statement about anyone's marks.
export const VERSES = [
  { ref: 'Joshua 1:9', text: 'Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.' },
  { ref: 'Philippians 4:13', text: 'I can do all things through Christ which strengtheneth me.' },
  { ref: 'Proverbs 4:7', text: 'Wisdom is the principal thing; therefore get wisdom: and with all thy getting get understanding.' },
  { ref: 'Galatians 6:9', text: 'And let us not be weary in well doing: for in due season we shall reap, if we faint not.' },
  { ref: 'Ecclesiastes 9:10', text: 'Whatsoever thy hand findeth to do, do it with thy might.' },
  { ref: 'James 1:5', text: 'If any of you lack wisdom, let him ask of God, that giveth to all men liberally, and upbraideth not; and it shall be given him.' },
  { ref: 'Isaiah 41:10', text: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee.' },
  { ref: 'Proverbs 16:3', text: 'Commit thy works unto the LORD, and thy thoughts shall be established.' },
];

export const VERSE_NOTE =
  'A verse of encouragement, shown only because you chose it. Your marks are not a punishment or a judgment from God.';

// Same message all day for one person, different people get different ones.
export function pickDaily(list, date = new Date(), seed = '') {
  const day = Math.floor(date.getTime() / 86400000);
  let hash = 0;
  for (const ch of String(seed)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return list[(day + hash) % list.length];
}

export function trimMessage(input) {
  return typeof input === 'string' ? input.trim().slice(0, MAX_MESSAGE_LENGTH) : '';
}

export function roleLabelFor(role) {
  return { student: 'Student', teacher: 'Teacher', institution: 'Institution', publisher: 'Publisher' }[role] ?? 'Member';
}
