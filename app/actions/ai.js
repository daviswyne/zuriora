'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getActionSession } from '@/lib/session';
import {
  AI_SUBJECTS,
  AiError,
  aiConfigured,
  aiErrorMessage,
  buildHomeworkMessages,
  buildQuizMessages,
  buildTutorMessages,
  callModel,
  clampInput,
  parseAiQuiz,
  AI_OFF_MESSAGE,
} from '@/lib/ai';
import { learningErrorMessage } from '@/lib/learning';
import { isUuid } from '@/lib/validation';

const WHO = ['student', 'teacher'];

// Counts the request against the person's allowance BEFORE anything is sent to the provider.
async function reserve(supabase, kind) {
  const { error } = await supabase.rpc('ai_reserve', { p_kind: kind });
  if (error) throw new AiError('LIMIT', error.message);
}

function readSubject(formData) {
  const subject = clampInput(formData.get('subject'), 60);
  return AI_SUBJECTS.includes(subject) ? subject : '';
}

export async function askTutorAction(_prev, formData) {
  const actor = await getActionSession(WHO);
  if (actor.error) return { error: actor.error };
  const subject = readSubject(formData);
  const question = clampInput(formData.get('question'));
  const values = { subject, question };
  if (!subject) return { errors: { subject: 'Choose a subject.' }, values };
  if (question.length < 5) return { errors: { question: 'Write your question (at least 5 characters).' }, values };

  try {
    const supabase = await createClient();
    if (!aiConfigured()) return { error: AI_OFF_MESSAGE, values };
    await reserve(supabase, 'tutor');
    const answer = await callModel({
      messages: buildTutorMessages({ subject, grade: actor.session.profile.grade_level, question }),
    });
    return { answer, values };
  } catch (error) {
    return { error: aiErrorMessage(error), values };
  }
}

export async function askHomeworkAction(_prev, formData) {
  const actor = await getActionSession(WHO);
  if (actor.error) return { error: actor.error };
  const subject = readSubject(formData);
  const question = clampInput(formData.get('question'));
  const attempt = clampInput(formData.get('attempt'));
  const values = { subject, question, attempt };
  if (!subject) return { errors: { subject: 'Choose a subject.' }, values };
  if (question.length < 5) return { errors: { question: 'Write the homework question (at least 5 characters).' }, values };

  try {
    const supabase = await createClient();
    if (!aiConfigured()) return { error: AI_OFF_MESSAGE, values };
    await reserve(supabase, 'homework');
    const answer = await callModel({ messages: buildHomeworkMessages({ subject, question, attempt }) });
    return { answer, values };
  } catch (error) {
    return { error: aiErrorMessage(error), values };
  }
}

// Makes a quiz with AI, checks it twice (here and in the database), then opens it.
// Without an AI key it falls back to the built-in question bank.
export async function generateAiQuizAction(_prev, formData) {
  const actor = await getActionSession(WHO);
  if (actor.error) return { error: actor.error };
  const subject = readSubject(formData);
  const topic = clampInput(formData.get('topic'), 100);
  const difficulty = clampInput(formData.get('difficulty'), 10);
  const count = Number(formData.get('count')) || 5;
  const values = { subject, topic, difficulty, count };
  if (!subject) return { errors: { subject: 'Choose a subject.' }, values };

  let quizId;
  try {
    const supabase = await createClient();
    await reserve(supabase, 'quiz');

    if (!aiConfigured()) {
      const { data, error } = await supabase.rpc('generate_bank_quiz', {
        p_subject: subject,
        p_topic: topic || null,
        p_difficulty: difficulty || null,
        p_count: count,
      });
      if (error || !isUuid(data)) return { error: learningErrorMessage(error), values };
      quizId = data;
    } else {
      const text = await callModel({ messages: buildQuizMessages({ subject, topic, count, difficulty }), maxTokens: 1800 });
      const questions = parseAiQuiz(text, count);
      const { data, error } = await supabase.rpc('create_quiz', {
        p_title: `${subject}${topic ? ` · ${topic}` : ''} (AI quiz)`.slice(0, 150),
        p_subject: subject,
        p_topic: topic || null,
        p_difficulty: ['easy', 'medium', 'hard'].includes(difficulty) ? difficulty : null,
        p_source: 'ai',
        p_questions: questions,
      });
      if (error || !isUuid(data)) return { error: learningErrorMessage(error), values };
      quizId = data;
    }
  } catch (error) {
    return { error: aiErrorMessage(error), values };
  }
  redirect(`/dashboard/learn/quiz/${quizId}`);
}
