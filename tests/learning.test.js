import test from 'node:test';
import assert from 'node:assert/strict';
import {
  boxLabel,
  collectAnswers,
  learningErrorMessage,
  parseCardsText,
  parseQuestionsText,
  percentLabel,
  scoreMessage,
  scoreTone,
  strictPlanSummary,
} from '../lib/learning.js';

const GOOD = `What is 2 + 2?
A) 3
B) 4
C) 5
Answer: B
Topic: Addition
Why: Two plus two is four.

Which is prime?
A. 9
B. 7
Answer: b`;

test('parseQuestionsText reads a well-formed quiz', () => {
  const { questions, errors } = parseQuestionsText(GOOD);
  assert.deepEqual(errors, []);
  assert.equal(questions.length, 2);
  assert.deepEqual(questions[0].options, ['3', '4', '5']);
  assert.equal(questions[0].correct_index, 1);
  assert.equal(questions[0].topic, 'Addition');
  assert.equal(questions[0].explanation, 'Two plus two is four.');
  assert.equal(questions[1].correct_index, 1);
  assert.equal(questions[1].topic, null);
});

test('parseQuestionsText handles Windows line endings', () => {
  const { questions, errors } = parseQuestionsText(GOOD.replace(/\n/g, '\r\n'));
  assert.deepEqual(errors, []);
  assert.equal(questions.length, 2);
});

test('parseQuestionsText reports each kind of mistake', () => {
  const cases = {
    'Only a question': /options/,
    'Q?\nA) x\nAnswer: A': /options/,
    'Q?\nA) x\nB) y': /Answer/,
    'Q?\nA) x\nB) y\nAnswer: C': /not one of the options/,
    'Q?\nA) x\nC) y\nAnswer: A': /in order/,
    'A) x\nB) y\nAnswer: A': /question text/,
  };
  for (const [text, pattern] of Object.entries(cases)) {
    const { questions, errors } = parseQuestionsText(text);
    assert.equal(questions.length, 0, text);
    assert.match(errors.join(' '), pattern, text);
  }
});

test('parseQuestionsText refuses empty input and quizzes over 50 questions', () => {
  assert.ok(parseQuestionsText('').errors.length);
  assert.ok(parseQuestionsText(null).errors.length);
  const many = Array.from({ length: 51 }, (_, i) => `Q${i}?\nA) a\nB) b\nAnswer: A`).join('\n\n');
  assert.match(parseQuestionsText(many).errors[0], /at most 50/);
});

test('parseQuestionsText keeps the good questions out of a bad quiz result', () => {
  const { questions, errors } = parseQuestionsText(`${GOOD}\n\nBroken?\nA) x`);
  assert.equal(questions.length, 2);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Question 3/);
});

test('parseCardsText reads front | back lines', () => {
  const { cards, errors } = parseCardsText('Mitochondria | Powerhouse of the cell\n\n  H2O | Water | extra bar kept  ');
  assert.deepEqual(errors, []);
  assert.equal(cards.length, 2);
  assert.equal(cards[1].back, 'Water | extra bar kept');
});

test('parseCardsText rejects bad lines', () => {
  assert.ok(parseCardsText('no divider here').errors.length);
  assert.ok(parseCardsText('| back only').errors.length);
  assert.ok(parseCardsText('front only |').errors.length);
  assert.ok(parseCardsText('').errors.length);
  assert.ok(parseCardsText(Array.from({ length: 101 }, (_, i) => `a${i} | b`).join('\n')).errors.length);
});

test('collectAnswers only keeps listed questions and valid indexes', () => {
  const form = new FormData();
  form.set('q_a', '2');
  form.set('q_b', '99');
  form.set('q_c', 'abc');
  form.set('q_d', '');
  form.set('q_other', '1');
  assert.deepEqual(collectAnswers(form, ['a', 'b', 'c', 'd', 'e']), { a: 2 });
});

test('learningErrorMessage maps database codes and hides unknown errors', () => {
  assert.match(learningErrorMessage({ message: 'ATTEMPT_LIMIT' }), /3 attempts/);
  assert.match(learningErrorMessage({ message: 'NO_QUESTIONS' }), /questions/);
  assert.equal(learningErrorMessage({ message: 'relation "x" does not exist' }), 'Something went wrong. Please try again.');
  assert.equal(learningErrorMessage(null), 'Something went wrong. Please try again.');
});

test('score messages are honest but never insulting', () => {
  const banned = /stupid|dumb|idiot|lazy|failure|pathetic|useless|punish|god/i;
  for (const p of [0, 10, 49, 50, 69, 70, 89, 90, 100]) {
    assert.ok(scoreMessage(p).length > 10);
    assert.doesNotMatch(scoreMessage(p), banned, `message for ${p}`);
  }
  assert.equal(scoreTone(95), 'green');
  assert.equal(scoreTone(55), 'amber');
  assert.equal(scoreTone(10), 'slate');
});

test('Strict Class wording is firm, never shaming, and mentions the target', () => {
  const low = strictPlanSummary({ reason: 'below_60', target_percent: 70 });
  const drop = strictPlanSummary({ reason: 'decline', target_percent: 70 });
  assert.match(low, /below 60%/);
  assert.match(drop, /dropped/);
  assert.match(low, /70%/);
  assert.doesNotMatch(`${low} ${drop}`, /stupid|dumb|lazy|failure|punish|god/i);
  assert.equal(strictPlanSummary(null), null);
});

test('percentLabel and boxLabel', () => {
  assert.equal(percentLabel(66.67), '66.7%');
  assert.equal(percentLabel('70'), '70%');
  assert.equal(percentLabel(null), '—');
  assert.equal(boxLabel(0), 'New');
  assert.equal(boxLabel(5), 'Box 5 (mastered)');
  assert.equal(boxLabel(99), 'New');
});
