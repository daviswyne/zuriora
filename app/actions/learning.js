'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getActionSession } from '@/lib/session';
import { collectAnswers, learningErrorMessage, parseCardsText, parseQuestionsText } from '@/lib/learning';
import { isUuid } from '@/lib/validation';

const LEARNERS = ['student', 'teacher'];

function clean(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

// ---------------------------------------------------------------- practice quizzes
export async function generatePracticeAction(_prev, formData) {
  const actor = await getActionSession(['student']);
  if (actor.error) return { error: actor.error };

  const subject = clean(formData.get('subject'), 60);
  const topic = clean(formData.get('topic'), 100);
  const difficulty = clean(formData.get('difficulty'), 10);
  const count = Number(formData.get('count'));
  if (!subject) return { errors: { subject: 'Choose a subject.' }, values: { subject, topic, difficulty, count } };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('generate_bank_quiz', {
    p_subject: subject,
    p_topic: topic || null,
    p_difficulty: difficulty || null,
    p_count: Number.isInteger(count) ? count : 10,
  });
  if (error || !isUuid(data)) return { error: learningErrorMessage(error), values: { subject, topic, difficulty, count } };
  redirect(`/dashboard/learn/quiz/${data}`);
}

// ---------------------------------------------------------------- taking quizzes
export async function submitQuizAction(_prev, formData) {
  const actor = await getActionSession(LEARNERS);
  if (actor.error) return { error: actor.error };

  const quizId = formData.get('quizId');
  const assignmentId = formData.get('assignmentId');
  if (!isUuid(quizId)) return { error: 'We could not find that quiz.' };
  const assignment = isUuid(assignmentId) ? assignmentId : null;

  const supabase = await createClient();
  // Only question ids that belong to this quiz are read from the form.
  const { data: questions, error: qError } = await supabase.from('quiz_questions').select('id').eq('quiz_id', quizId);
  if (qError || !questions?.length) return { error: 'We could not find that quiz.' };
  const answers = collectAnswers(formData, questions.map((q) => q.id));

  const { data, error } = await supabase.rpc('submit_quiz_attempt', {
    p_quiz: quizId,
    p_assignment: assignment,
    p_answers: answers,
  });
  if (error || !isUuid(data)) return { error: learningErrorMessage(error) };
  revalidatePath('/dashboard/learn');
  redirect(`/dashboard/learn/attempts/${data}`);
}

// ---------------------------------------------------------------- Strict Class
export async function startStrictSessionAction(_prev, formData) {
  const actor = await getActionSession(['student']);
  if (actor.error) return { error: actor.error };
  const kind = formData.get('kind') === 'retest' ? 'retest' : 'practice';

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('start_strict_session', { p_kind: kind });
  if (error || !isUuid(data)) return { error: learningErrorMessage(error) };
  redirect(`/dashboard/learn/quiz/${data}`);
}

// ---------------------------------------------------------------- flashcards
export async function createDeckAction(_prev, formData) {
  const actor = await getActionSession(LEARNERS);
  if (actor.error) return { error: actor.error };
  const title = clean(formData.get('title'), 100);
  const subject = clean(formData.get('subject'), 60);
  const values = { title, subject };
  if (title.length < 2) return { errors: { title: 'Give the deck a name (2 characters or more).' }, values };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('flashcard_decks')
    .insert({ owner_id: actor.session.user.id, title, subject: subject || null })
    .select('id')
    .single();
  if (error || !data) return { error: learningErrorMessage(error), values };
  revalidatePath('/dashboard/learn/flashcards');
  redirect(`/dashboard/learn/flashcards/${data.id}`);
}

export async function addCardsAction(_prev, formData) {
  const actor = await getActionSession(LEARNERS);
  if (actor.error) return { error: actor.error };
  const deckId = formData.get('deckId');
  if (!isUuid(deckId)) return { error: 'We could not find that deck.' };
  const text = formData.get('cards');
  const { cards, errors } = parseCardsText(typeof text === 'string' ? text : '');
  if (errors.length) return { errors: { cards: errors.slice(0, 3).join(' ') }, values: { cards: text } };

  const supabase = await createClient();
  const { error } = await supabase.from('flashcards').insert(cards.map((c) => ({ ...c, deck_id: deckId })));
  if (error) return { error: learningErrorMessage(error), values: { cards: text } };
  revalidatePath(`/dashboard/learn/flashcards/${deckId}`);
  return { success: `Added ${cards.length} card${cards.length === 1 ? '' : 's'}.` };
}

export async function reviewCardAction(_prev, formData) {
  const actor = await getActionSession(LEARNERS);
  if (actor.error) return { error: actor.error };
  const cardId = formData.get('cardId');
  const deckId = formData.get('deckId');
  if (!isUuid(cardId)) return { error: 'We could not find that card.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('review_flashcard', { p_card: cardId, p_known: formData.get('known') === 'yes' });
  if (error) return { error: learningErrorMessage(error) };
  if (isUuid(deckId)) revalidatePath(`/dashboard/learn/flashcards/${deckId}`);
  return { success: 'Saved.' };
}

export async function deleteDeckAction(_prev, formData) {
  const actor = await getActionSession(LEARNERS);
  if (actor.error) return { error: actor.error };
  const deckId = formData.get('deckId');
  if (!isUuid(deckId)) return { error: 'We could not find that deck.' };
  const supabase = await createClient();
  const { error } = await supabase.from('flashcard_decks').delete().eq('id', deckId);
  if (error) return { error: learningErrorMessage(error) };
  revalidatePath('/dashboard/learn/flashcards');
  redirect('/dashboard/learn/flashcards');
}

export async function deleteCardAction(_prev, formData) {
  const actor = await getActionSession(LEARNERS);
  if (actor.error) return { error: actor.error };
  const cardId = formData.get('cardId');
  const deckId = formData.get('deckId');
  if (!isUuid(cardId)) return { error: 'We could not find that card.' };
  const supabase = await createClient();
  const { error } = await supabase.from('flashcards').delete().eq('id', cardId);
  if (error) return { error: learningErrorMessage(error) };
  if (isUuid(deckId)) revalidatePath(`/dashboard/learn/flashcards/${deckId}`);
  return { success: 'Card removed.' };
}

// ---------------------------------------------------------------- teachers: classes, quizzes, assignments
export async function createClassAction(_prev, formData) {
  const actor = await getActionSession(['teacher']);
  if (actor.error) return { error: actor.error };
  const name = clean(formData.get('name'), 100);
  const gradeLevel = clean(formData.get('gradeLevel'), 40);
  const subject = clean(formData.get('subject'), 60);
  const institutionId = formData.get('institutionId');
  const values = { name, gradeLevel, subject, institutionId };
  if (name.length < 2) return { errors: { name: 'Give the class a name (2 characters or more).' }, values };
  if (!isUuid(institutionId)) return { errors: { institutionId: 'Choose an institution.' }, values };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('classes')
    .insert({
      teacher_id: actor.session.user.id,
      institution_id: institutionId,
      name,
      grade_level: gradeLevel || null,
      subject: subject || null,
    })
    .select('id')
    .single();
  if (error || !data) {
    const duplicate = `${error?.code}` === '23505';
    return { error: duplicate ? 'You already have a class with that name.' : learningErrorMessage(error), values };
  }
  revalidatePath('/dashboard/teacher/classes');
  redirect(`/dashboard/teacher/classes/${data.id}`);
}

export async function addClassStudentAction(_prev, formData) {
  const actor = await getActionSession(['teacher']);
  if (actor.error) return { error: actor.error };
  const classId = formData.get('classId');
  const studentId = formData.get('studentId');
  if (!isUuid(classId) || !isUuid(studentId)) return { error: 'Choose a student to add.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('add_class_student', { p_class: classId, p_student: studentId });
  if (error) return { error: learningErrorMessage(error) };
  revalidatePath(`/dashboard/teacher/classes/${classId}`);
  return { success: 'Student added.' };
}

export async function removeClassStudentAction(_prev, formData) {
  const actor = await getActionSession(['teacher']);
  if (actor.error) return { error: actor.error };
  const classId = formData.get('classId');
  const studentId = formData.get('studentId');
  if (!isUuid(classId) || !isUuid(studentId)) return { error: 'We could not find that student.' };
  const supabase = await createClient();
  const { error } = await supabase.from('class_members').delete().eq('class_id', classId).eq('student_id', studentId);
  if (error) return { error: learningErrorMessage(error) };
  revalidatePath(`/dashboard/teacher/classes/${classId}`);
  return { success: 'Student removed from the class.' };
}

export async function createQuizAction(_prev, formData) {
  const actor = await getActionSession(['teacher']);
  if (actor.error) return { error: actor.error };
  const title = clean(formData.get('title'), 150);
  const subject = clean(formData.get('subject'), 60);
  const topic = clean(formData.get('topic'), 100);
  const text = typeof formData.get('questions') === 'string' ? formData.get('questions') : '';
  const values = { title, subject, topic, questions: text };
  const errors = {};
  if (title.length < 2) errors.title = 'Give the quiz a title (2 characters or more).';
  if (!subject) errors.subject = 'Enter a subject.';
  const parsed = parseQuestionsText(text);
  if (parsed.errors.length) errors.questions = parsed.errors.slice(0, 3).join(' ');
  if (Object.keys(errors).length) return { errors, values };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_quiz', {
    p_title: title,
    p_subject: subject,
    p_topic: topic || null,
    p_difficulty: null,
    p_source: 'teacher',
    p_questions: parsed.questions,
  });
  if (error || !isUuid(data)) return { error: learningErrorMessage(error), values };
  revalidatePath('/dashboard/teacher/quizzes');
  return { success: `Quiz saved with ${parsed.questions.length} question${parsed.questions.length === 1 ? '' : 's'}.` };
}

export async function createAssignmentAction(_prev, formData) {
  const actor = await getActionSession(['teacher']);
  if (actor.error) return { error: actor.error };
  const classId = formData.get('classId');
  const quizId = formData.get('quizId');
  const title = clean(formData.get('title'), 150);
  const instructions = clean(formData.get('instructions'), 1000);
  const due = clean(formData.get('dueAt'), 20);
  const values = { quizId, title, instructions, dueAt: due };
  if (!isUuid(classId)) return { error: 'We could not find that class.', values };
  if (!isUuid(quizId)) return { errors: { quizId: 'Choose a quiz.' }, values };
  if (title.length < 2) return { errors: { title: 'Give the assignment a title (2 characters or more).' }, values };
  let dueAt = null;
  if (due) {
    const d = new Date(`${due}T23:59:59Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(due) || Number.isNaN(d.getTime())) {
      return { errors: { dueAt: 'Enter a valid date.' }, values };
    }
    dueAt = d.toISOString();
  }

  const supabase = await createClient();
  const { error } = await supabase.from('assignments').insert({
    class_id: classId,
    quiz_id: quizId,
    title,
    instructions: instructions || null,
    due_at: dueAt,
    created_by: actor.session.user.id,
  });
  if (error) return { error: 'We could not create the assignment. Check that you own the quiz and teach the class.', values };
  revalidatePath(`/dashboard/teacher/classes/${classId}`);
  return { success: 'Assignment created. Students in the class can see it now.' };
}
