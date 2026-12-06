// Pure helpers for quizzes, flashcards and Strict Class (no framework imports,
// so they can be unit tested and used on both server and browser).

export const QUESTION_COUNTS = [5, 10, 15, 20];
export const DIFFICULTIES = [
  { value: '', label: 'Any difficulty' },
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];
export const STRICT_TARGET = 70;
export const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

// Plain-language messages for the codes raised by the database functions.
export function learningErrorMessage(error) {
  const text = `${error?.message ?? ''}`;
  const known = {
    NO_QUESTIONS: 'We do not have questions for that choice yet. Try another subject or topic.',
    RATE_LIMIT: 'You have made a lot of quizzes today. Please take a break and try again tomorrow.',
    ATTEMPT_LIMIT: 'You have used all 3 attempts for this assignment.',
    NOT_FOUND: 'We could not find that. It may have been removed, or it may not be shared with you.',
    NO_ACTIVE_PLAN: 'You do not have an active Strict Class plan.',
    NO_WEAK_TOPICS: 'There are no weak topics to practise yet.',
    NOT_IN_INSTITUTION: 'That student is not an active member of your institution.',
    LIMIT_REACHED: 'You have reached the limit for this. Remove something first.',
    WRONG_ROLE: 'Your account type cannot do that.',
    INVALID_QUESTIONS: 'The questions are not valid. Each needs text, 2 to 6 options and one correct answer.',
    INVALID_INPUT: 'Please check what you entered and try again.',
    INVALID_ANSWERS: 'Your answers could not be read. Please try again.',
  };
  for (const [code, message] of Object.entries(known)) {
    if (text.includes(code)) return message;
  }
  return 'Something went wrong. Please try again.';
}

// Feedback after a quiz. Always honest, never insulting or shaming.
export function scoreMessage(percent) {
  if (percent >= 90) return 'Excellent work. You clearly know this material.';
  if (percent >= 70) return 'Good job. You are on track. Review the questions you missed.';
  if (percent >= 50) return 'A fair start. Look at the explanations below, then try again. Improvement comes with practice.';
  return 'This one was tough, and that is useful information. The explanations below show where to focus. You can try again.';
}

export function scoreTone(percent) {
  if (percent >= 70) return 'green';
  if (percent >= 50) return 'amber';
  return 'slate';
}

export function strictPlanSummary(plan) {
  if (!plan) return null;
  const why =
    plan.reason === 'decline'
      ? 'Your recent scores dropped compared with your earlier ones.'
      : 'Your last three quiz scores averaged below 60%.';
  return `${why} Strict Class is a short, structured plan to get you back on track. Practise your weak topics, then pass a retest with ${plan.target_percent}% or more.`;
}

// Parses a teacher's plain-text quiz. Format, blocks separated by a blank line:
//
//   What is 2 + 2?
//   A) 3
//   B) 4
//   Answer: B
//   Topic: Addition        (optional)
//   Why: Two plus two is four.   (optional)
export function parseQuestionsText(text) {
  const errors = [];
  const questions = [];
  if (typeof text !== 'string' || !text.trim()) return { questions, errors: ['Write at least one question.'] };
  const blocks = text.replace(/\r\n/g, '\n').trim().split(/\n\s*\n/);
  if (blocks.length > 50) return { questions, errors: ['A quiz can have at most 50 questions.'] };

  blocks.forEach((block, i) => {
    const label = `Question ${i + 1}`;
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const promptLines = [];
    const options = [];
    let answer = null;
    let topic = '';
    let why = '';
    for (const line of lines) {
      const opt = line.match(/^([A-Fa-f])[).:]\s*(.+)$/);
      const ans = line.match(/^answer\s*[:=]\s*([A-Fa-f])\s*$/i);
      const top = line.match(/^topic\s*:\s*(.+)$/i);
      const wh = line.match(/^(why|explanation)\s*:\s*(.+)$/i);
      if (ans) answer = ans[1].toUpperCase();
      else if (top) topic = top[1].trim();
      else if (wh) why = wh[2].trim();
      else if (opt && promptLines.length > 0) options.push({ letter: opt[1].toUpperCase(), text: opt[2].trim() });
      else if (options.length === 0) promptLines.push(line);
      else errors.push(`${label}: could not read the line "${line.slice(0, 40)}".`);
    }
    const prompt = promptLines.join(' ').trim();
    if (!prompt || /^[A-Fa-f][).:]\s/.test(lines[0])) return errors.push(`${label}: the question text is missing.`);
    if (prompt.length > 1000) return errors.push(`${label}: the question is too long.`);
    if (options.length < 2 || options.length > 6) return errors.push(`${label}: give between 2 and 6 options (A, B, C...).`);
    if (options.some((o, idx) => o.letter !== OPTION_LETTERS[idx])) return errors.push(`${label}: options must go A, B, C in order.`);
    if (options.some((o) => o.text.length > 300)) return errors.push(`${label}: an option is too long.`);
    if (!answer) return errors.push(`${label}: add a line like "Answer: B".`);
    const correct = OPTION_LETTERS.indexOf(answer);
    if (correct >= options.length) return errors.push(`${label}: the answer ${answer} is not one of the options.`);
    if (topic.length > 100) return errors.push(`${label}: the topic is too long.`);
    if (why.length > 1000) return errors.push(`${label}: the explanation is too long.`);
    questions.push({
      prompt,
      options: options.map((o) => o.text),
      correct_index: correct,
      explanation: why || null,
      topic: topic || null,
    });
  });
  return { questions, errors };
}

// "front | back" per line, up to 100 cards at a time.
export function parseCardsText(text) {
  const cards = [];
  const errors = [];
  if (typeof text !== 'string' || !text.trim()) return { cards, errors: ['Write at least one card.'] };
  const lines = text.replace(/\r\n/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length > 100) return { cards, errors: ['Add at most 100 cards at a time.'] };
  lines.forEach((line, i) => {
    const at = line.indexOf('|');
    const front = at > 0 ? line.slice(0, at).trim() : '';
    const back = at > 0 ? line.slice(at + 1).trim() : '';
    if (!front || !back) return errors.push(`Line ${i + 1}: use the form  front | back`);
    if (front.length > 500 || back.length > 1000) return errors.push(`Line ${i + 1}: this card is too long.`);
    cards.push({ front, back });
  });
  return { cards, errors };
}

// Turns the form's answer fields into { questionId: index }. Anything else is dropped.
export function collectAnswers(formData, questionIds) {
  const answers = {};
  for (const id of questionIds) {
    const raw = formData.get(`q_${id}`);
    if (raw === null || raw === '') continue;
    const n = Number(raw);
    if (Number.isInteger(n) && n >= 0 && n <= 5) answers[id] = n;
  }
  return answers;
}

export function percentLabel(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const n = Number(value);
  return `${Number.isInteger(n) ? n : n.toFixed(1)}%`;
}

export const LEITNER_LABELS = ['New', 'Box 1', 'Box 2', 'Box 3', 'Box 4', 'Box 5 (mastered)'];
export function boxLabel(box) {
  return LEITNER_LABELS[box] ?? 'New';
}
