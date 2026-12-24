// Data access for the dashboards. In live mode every query runs as the signed-in
// user, so Row Level Security decides what comes back. In demo mode the same
// shapes are returned from sample data.
import { createClient } from '@/lib/supabase/server';
import { DEMO_BOOKS, DEMO_DATA, DEMO_MY_BOOKS } from '@/lib/demo-data';
import { FILE_KINDS, PAGE_SIZE } from '@/lib/library';
import { isUuid } from '@/lib/validation';

function fail(message) {
  // Caught by app/error.js, which shows a friendly message.
  throw new Error(message);
}

// Institutions the current student or teacher has joined or requested to join.
export async function getMyMemberships(session) {
  if (session.mode === 'demo') return DEMO_DATA.memberships[session.profile.role] ?? [];

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('memberships')
    .select('id, role, status, created_at, institutions(id, name, type, country)')
    .eq('user_id', session.user.id)
    .order('created_at', { ascending: false });
  if (error) fail('Could not load your institutions.');
  return data ?? [];
}

// Active students in the institutions the teacher belongs to (RLS-limited).
export async function getTeacherRoster(session) {
  if (session.mode === 'demo') return DEMO_DATA.roster;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('memberships')
    .select('id, institution_id, role, status, institutions(name), profiles:user_id(full_name, grade_level)')
    .eq('role', 'student')
    .eq('status', 'active')
    .order('created_at', { ascending: true });
  if (error) fail('Could not load your students.');
  return data ?? [];
}

export async function getOwnedInstitution(session) {
  if (session.mode === 'demo') return DEMO_DATA.institution;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('institutions')
    .select('id, name, type, country, description, join_code, created_at')
    .eq('owner_id', session.user.id)
    .maybeSingle();
  if (error) fail('Could not load your institution.');
  return data;
}

export async function getInstitutionMembers(session, institutionId) {
  if (session.mode === 'demo') return DEMO_DATA.members;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('memberships')
    .select('id, user_id, role, status, created_at, profiles:user_id(full_name, grade_level)')
    .eq('institution_id', institutionId)
    .order('created_at', { ascending: true });
  if (error) fail('Could not load your members.');
  return data ?? [];
}

export async function getMyPublisher(session) {
  if (session.mode === 'demo') return DEMO_DATA.publisher;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('publishers')
    .select('id, name, description, website, contact_email, verified, created_at')
    .eq('owner_id', session.user.id)
    .maybeSingle();
  if (error) fail('Could not load your publisher profile.');
  return data;
}

// ---------------------------------------------------------------- Phase 2: library

// Never use select('*') on books: reviewed_by is deliberately unreadable.
const BOOK_COLUMNS =
  'id, publisher_id, owner_id, title, author, description, grade_level, subject, topic, language, isbn, ' +
  'access_type, price_cents, currency, copyright_holder, rights_confirmed, cover_path, preview_path, ' +
  'file_path, file_size, status, review_note, submitted_at, reviewed_at, published_at, created_at, updated_at, ' +
  'publishers(id, name, verified)';

// Published books matching the search form. Returns { books, total }.
export async function searchBooks(session, filters) {
  if (session.mode === 'demo') {
    const q = filters.q.toLowerCase();
    const matches = DEMO_BOOKS.filter(
      (b) =>
        (!q || [b.title, b.author, b.topic, b.description].some((v) => v?.toLowerCase().includes(q))) &&
        (!filters.grade || b.grade_level === filters.grade) &&
        (!filters.subject || b.subject === filters.subject) &&
        (!filters.access || b.access_type === filters.access) &&
        (!filters.publisher || b.publisher_id === filters.publisher),
    );
    const start = (filters.page - 1) * PAGE_SIZE;
    return { books: matches.slice(start, start + PAGE_SIZE), total: matches.length };
  }

  const supabase = await createClient();
  let query = supabase.from('books').select(BOOK_COLUMNS, { count: 'exact' }).eq('status', 'approved');
  if (filters.q) {
    // sanitizeSearchTerm() already removed every character with filter meaning
    const term = `%${filters.q}%`;
    query = query.or(`title.ilike.${term},author.ilike.${term},topic.ilike.${term},description.ilike.${term}`);
  }
  if (filters.grade) query = query.eq('grade_level', filters.grade);
  if (filters.subject) query = query.eq('subject', filters.subject);
  if (filters.access) query = query.eq('access_type', filters.access);
  if (filters.publisher) query = query.eq('publisher_id', filters.publisher);

  const from = (filters.page - 1) * PAGE_SIZE;
  const { data, error, count } = await query
    .order('published_at', { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (error) fail('Could not load the library.');
  return { books: data ?? [], total: count ?? 0 };
}

// Publishers the person is allowed to see, for the library filter.
export async function getLibraryPublishers(session) {
  if (session.mode === 'demo') return [{ id: demoPublisherId(), name: 'Savanna Press' }];
  const supabase = await createClient();
  const { data, error } = await supabase.from('publishers').select('id, name').order('name', { ascending: true });
  if (error) fail('Could not load publishers.');
  return data ?? [];
}

function demoPublisherId() {
  return DEMO_BOOKS[0].publisher_id;
}

// One book. Row Level Security decides visibility: readers get published books
// only, the publisher gets their own drafts too, administrators get everything.
export async function getBook(session, id) {
  if (!isUuid(id) && session.mode === 'live') return null;
  if (session.mode === 'demo') {
    return [...DEMO_BOOKS, ...DEMO_MY_BOOKS].find((b) => b.id === id) ?? null;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from('books').select(BOOK_COLUMNS).eq('id', id).maybeSingle();
  if (error) fail('Could not load that book.');
  return data;
}

export async function getMyBooks(session) {
  if (session.mode === 'demo') return DEMO_MY_BOOKS;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('books')
    .select(BOOK_COLUMNS)
    .eq('owner_id', session.user.id)
    .order('updated_at', { ascending: false });
  if (error) fail('Could not load your books.');
  return data ?? [];
}

// Administrator: submitted books, oldest first.
export async function getReviewQueue(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('books')
    .select(BOOK_COLUMNS)
    .eq('status', 'submitted')
    .order('submitted_at', { ascending: true });
  if (error) fail('Could not load the review queue.');
  return data ?? [];
}

// Administrator: every publisher, with verification state.
export async function getAllPublishers(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('publishers')
    .select('id, name, description, website, contact_email, verified, created_at')
    .order('created_at', { ascending: false });
  if (error) fail('Could not load publishers.');
  return data ?? [];
}

// Short-lived links for cover images (the buckets are private). Returns a map
// of storage path -> URL. Books without a cover simply have no entry.
export async function getCoverUrls(session, books) {
  const urls = {};
  if (session.mode === 'demo') return urls;
  const paths = [...new Set(books.map((b) => b.cover_path).filter(Boolean))];
  if (paths.length === 0) return urls;

  const supabase = await createClient();
  const { data } = await supabase.storage.from(FILE_KINDS.cover.bucket).createSignedUrls(paths, 60 * 60);
  for (const item of data ?? []) {
    if (item.signedUrl && item.path) urls[item.path] = item.signedUrl;
  }
  return urls;
}

// ---------------------------------------------------------------- Phase 3: learning
// Every query runs as the signed-in user, so Row Level Security limits the rows.
// In demo mode there is no database, so these return empty results.

export async function getBankCatalog(session) {
  if (session.mode === 'demo') {
    return [
      { subject: 'Mathematics', topic: 'Algebra', difficulty: 'easy', questions: 5 },
      { subject: 'Science', topic: 'Cells', difficulty: 'easy', questions: 5 },
    ];
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('bank_catalog');
  if (error) fail('Could not load the practice topics.');
  return data ?? [];
}

export async function getMyAttempts(session, limit = 10) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('quiz_attempts')
    .select('id, quiz_title, subject, topic, source, total, correct_count, score_percent, submitted_at, assignment_id')
    .eq('user_id', session.user.id)
    .order('submitted_at', { ascending: false })
    .limit(limit);
  if (error) fail('Could not load your results.');
  return data ?? [];
}

export async function getMyTopicStats(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('my_topic_stats');
  if (error) fail('Could not load your progress.');
  return data ?? [];
}

export async function getMyStrictPlan(session) {
  if (session.mode === 'demo') return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('strict_plans')
    .select('id, status, reason, baseline_percent, target_percent, weak_topics, practice_quiz_id, retest_quiz_id, retests_taken, best_retest, recovered_at, created_at')
    .eq('user_id', session.user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) fail('Could not load your Strict Class plan.');
  return data;
}

// A quiz and its questions WITHOUT answers (the database never lets clients read the keys here).
export async function getQuizForTaking(session, quizId) {
  if (session.mode === 'demo' || !isUuid(quizId)) return null;
  const supabase = await createClient();
  const { data: quiz, error } = await supabase
    .from('quizzes')
    .select('id, title, subject, topic, difficulty, source, owner_id, quiz_questions(id, position, prompt, options, topic)')
    .eq('id', quizId)
    .maybeSingle();
  if (error) fail('Could not load the quiz.');
  if (!quiz) return null;
  quiz.quiz_questions = [...(quiz.quiz_questions ?? [])].sort((a, b) => a.position - b.position);
  return quiz;
}

export async function getAttempt(session, attemptId) {
  if (session.mode === 'demo' || !isUuid(attemptId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('quiz_attempts')
    .select(
      'id, user_id, quiz_id, assignment_id, quiz_title, subject, topic, source, total, correct_count, score_percent, submitted_at, attempt_answers(id, position, prompt, options, chosen_index, correct_index, is_correct, explanation, topic)',
    )
    .eq('id', attemptId)
    .maybeSingle();
  if (error) fail('Could not load the result.');
  if (!data) return null;
  data.attempt_answers = [...(data.attempt_answers ?? [])].sort((a, b) => a.position - b.position);
  return data;
}

// Assignments for a student (RLS limits them to their classes), with their attempts so far.
export async function getMyAssignments(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('assignments')
    .select('id, title, instructions, due_at, created_at, quiz_id, class_id, classes(name), quizzes(title, subject)')
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) fail('Could not load your assignments.');
  const list = data ?? [];
  if (list.length === 0) return [];
  const { data: attempts } = await supabase
    .from('quiz_attempts')
    .select('assignment_id, score_percent')
    .eq('user_id', session.user.id)
    .in('assignment_id', list.map((a) => a.id));
  return list.map((a) => {
    const mine = (attempts ?? []).filter((x) => x.assignment_id === a.id);
    return {
      ...a,
      attempts: mine.length,
      best: mine.length ? Math.max(...mine.map((x) => Number(x.score_percent))) : null,
    };
  });
}

export async function getMyClasses(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('classes')
    .select('id, name, grade_level, subject, teacher_id, institution_id, created_at, institutions(name), class_members(count)')
    .order('created_at', { ascending: false });
  if (error) fail('Could not load your classes.');
  return data ?? [];
}

export async function getClass(session, classId) {
  if (session.mode === 'demo' || !isUuid(classId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('classes')
    .select('id, name, grade_level, subject, teacher_id, institution_id, institutions(name)')
    .eq('id', classId)
    .maybeSingle();
  if (error) fail('Could not load the class.');
  return data;
}

export async function getClassProgress(session, classId) {
  if (session.mode === 'demo' || !isUuid(classId)) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('class_progress', { p_class: classId });
  if (error && `${error.message}`.includes('PREMIUM_REQUIRED')) return null; // locked: free plan
  if (error) fail('Could not load class progress.');
  return data ?? [];
}

export async function getClassTopicStats(session, classId) {
  if (session.mode === 'demo' || !isUuid(classId)) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('class_topic_stats', { p_class: classId });
  if (error && `${error.message}`.includes('PREMIUM_REQUIRED')) return null; // locked: free plan
  if (error) fail('Could not load topic results.');
  return data ?? [];
}

export async function getClassAssignments(session, classId) {
  if (session.mode === 'demo' || !isUuid(classId)) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('assignments')
    .select('id, title, due_at, created_at, quizzes(title)')
    .eq('class_id', classId)
    .order('created_at', { ascending: false });
  if (error) fail('Could not load assignments.');
  return data ?? [];
}

// Active students in the teacher's institution who are not yet in the class.
export async function getAddableStudents(session, cls) {
  if (session.mode === 'demo' || !cls) return [];
  const supabase = await createClient();
  const [{ data: members }, { data: inClass }] = await Promise.all([
    supabase
      .from('memberships')
      .select('user_id, profiles:user_id(full_name, grade_level)')
      .eq('institution_id', cls.institution_id)
      .eq('role', 'student')
      .eq('status', 'active'),
    supabase.from('class_members').select('student_id').eq('class_id', cls.id),
  ]);
  const taken = new Set((inClass ?? []).map((m) => m.student_id));
  return (members ?? []).filter((m) => !taken.has(m.user_id));
}

export async function getMyQuizzes(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('quizzes')
    .select('id, title, subject, topic, source, created_at, quiz_questions(count)')
    .eq('owner_id', session.user.id)
    .eq('source', 'teacher')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) fail('Could not load your quizzes.');
  return data ?? [];
}

export async function getMyDecks(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('flashcard_decks')
    .select('id, title, subject, created_at, flashcards(count)')
    .eq('owner_id', session.user.id)
    .order('created_at', { ascending: false });
  if (error) fail('Could not load your decks.');
  return data ?? [];
}

// A deck with its cards and this user's progress on each (box, due date).
export async function getDeck(session, deckId) {
  if (session.mode === 'demo' || !isUuid(deckId)) return null;
  const supabase = await createClient();
  const { data: deck, error } = await supabase
    .from('flashcard_decks')
    .select('id, title, subject, owner_id, flashcards(id, front, back, created_at)')
    .eq('id', deckId)
    .maybeSingle();
  if (error) fail('Could not load the deck.');
  if (!deck) return null;
  const { data: progress } = await supabase
    .from('flashcard_progress')
    .select('card_id, box, due_at, reviews')
    .eq('user_id', session.user.id);
  const byCard = new Map((progress ?? []).map((p) => [p.card_id, p]));
  const now = Date.now();
  deck.cards = (deck.flashcards ?? [])
    .map((c) => {
      const p = byCard.get(c.id);
      return { ...c, box: p?.box ?? 0, reviews: p?.reviews ?? 0, due: !p || new Date(p.due_at).getTime() <= now };
    })
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  return deck;
}

// Reports for an institution owner: classes with their teacher and size.
export async function getInstitutionClasses(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('classes')
    .select('id, name, grade_level, subject, created_at, profiles:teacher_id(full_name), class_members(count)')
    .order('created_at', { ascending: false });
  if (error) fail('Could not load classes.');
  return data ?? [];
}

// ---------------------------------------------------------------- Phase 4: community
export async function getContacts(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('my_contacts');
  if (error) fail('Could not load your contacts.');
  return data ?? [];
}

export async function getConversations(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('my_conversations');
  if (error) fail('Could not load your messages.');
  return data ?? [];
}

export async function getUnreadCount(session) {
  if (session.mode === 'demo') return 0;
  const supabase = await createClient();
  const { data } = await supabase.rpc('unread_message_count');
  return Number(data ?? 0);
}

// One conversation (only if the caller is in it) with its messages, oldest first.
export async function getThread(session, conversationId) {
  if (session.mode === 'demo' || !isUuid(conversationId)) return null;
  const list = await getConversations(session);
  const conversation = list.find((c) => c.id === conversationId);
  if (!conversation) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('messages')
    .select('id, sender_id, body, created_at, read_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(300);
  if (error) fail('Could not load the messages.');
  return { conversation, messages: data ?? [] };
}

export async function getMyPoints(session) {
  if (session.mode === 'demo') return { total: 0, today: 0, streak: 0 };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('my_points');
  if (error) fail('Could not load your points.');
  const row = data?.[0] ?? {};
  return { total: Number(row.total ?? 0), today: Number(row.today ?? 0), streak: Number(row.streak ?? 0) };
}

export async function getMyAchievements(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from('user_achievements').select('key, earned_at').eq('user_id', session.user.id);
  if (error) fail('Could not load your achievements.');
  return data ?? [];
}

export async function getCommunitySettings(session) {
  const defaults = { leaderboard_name: true, encouragement: true, daily_verse: false };
  if (session.mode === 'demo') return defaults;
  const supabase = await createClient();
  const { data } = await supabase
    .from('community_settings')
    .select('leaderboard_name, encouragement, daily_verse')
    .eq('user_id', session.user.id)
    .maybeSingle();
  return data ?? defaults;
}

// Competitions the caller can see (RLS: class members, teacher, institution owner).
export async function getCompetitions(session, classId = null) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  let query = supabase
    .from('competitions')
    .select('id, class_id, assignment_id, quiz_id, title, starts_at, ends_at, classes(name)')
    .order('ends_at', { ascending: false })
    .limit(30);
  if (classId && isUuid(classId)) query = query.eq('class_id', classId);
  const { data, error } = await query;
  if (error) fail('Could not load competitions.');
  return data ?? [];
}

export async function getCompetition(session, id) {
  if (session.mode === 'demo' || !isUuid(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('competitions')
    .select('id, class_id, assignment_id, quiz_id, title, starts_at, ends_at, classes(name)')
    .eq('id', id)
    .maybeSingle();
  if (error) fail('Could not load the competition.');
  return data;
}

export async function getLeaderboard(session, id) {
  if (session.mode === 'demo' || !isUuid(id)) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('competition_leaderboard', { p_competition: id });
  if (error) fail('Could not load the leaderboard.');
  return data ?? [];
}

export async function getOpenReports(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('message_reports')
    .select('id, reason, details, message_body, status, created_at, reporter:reporter_id(full_name), reported:reported_user(full_name)')
    .eq('status', 'open')
    .order('created_at', { ascending: true })
    .limit(50);
  if (error) fail('Could not load reports.');
  return data ?? [];
}

// The signed-in person's plan. Demo mode is always the free plan.
export async function getMyPlan(session) {
  if (session.mode === 'demo') return { isPremium: false, endsAt: null };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('my_plan');
  if (error) fail('Could not load your plan.');
  const row = data?.[0] ?? {};
  const isPremium = row.is_premium === true;
  let lastEndedAt = null;
  if (!isPremium) {
    // A person can read only their own plan row (row-level security), so this is safe.
    const { data: past } = await supabase.from('subscriptions').select('ends_at').eq('user_id', session.user.id).maybeSingle();
    lastEndedAt = past?.ends_at ?? null;
  }
  return { isPremium, endsAt: row.ends_at ?? null, lastEndedAt };
}

// Administrator: everyone who has had Premium, newest end date first.
export async function getPremiumMembers(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_list_premium');
  if (error) fail('Could not load Premium members.');
  return data ?? [];
}

// A class roster without results. Used when the progress report is locked.
export async function getClassRoster(session, classId) {
  if (session.mode === 'demo' || !isUuid(classId)) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('class_members')
    .select('student_id, profiles:student_id(full_name)')
    .eq('class_id', classId);
  if (error) fail('Could not load the class list.');
  return (data ?? [])
    .map((m) => ({ student_id: m.student_id, full_name: m.profiles?.full_name ?? 'Student' }))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));
}

// Administrator: anonymous per-student pilot results (labels S1, S2, ...).
export async function getPilotRows(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('pilot_summary');
  if (error) fail('Could not load the pilot results.');
  return data ?? [];
}

// ---------------------------------------------------------------- role requests
// The signed-in person's latest request for a teacher, institution or publisher account.
export async function getMyRoleRequest(session) {
  if (session.mode === 'demo') return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from('role_requests')
    .select('id, requested_role, organisation, status, review_note, created_at, reviewed_at')
    .eq('user_id', session.user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

// Administrator: requests waiting for a decision, oldest first.
export async function getRoleRequests(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_list_role_requests');
  if (error) fail('Could not load account requests.');
  return data ?? [];
}

// Under-18 students waiting for a teacher or school to confirm that they may message.
export async function getMinorsAwaiting(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('minors_awaiting_confirmation');
  if (error) fail('Could not load students waiting for confirmation.');
  return data ?? [];
}

export async function getMyMessagingStatus(session) {
  if (session.mode === 'demo') return { is_minor: false, confirmed: true };
  const supabase = await createClient();
  const { data } = await supabase.rpc('my_messaging_status');
  return data?.[0] ?? { is_minor: false, confirmed: true };
}

export async function getTeacherRequestsForMySchool(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('institution_list_teacher_requests');
  if (error) fail('Could not load teacher requests.');
  return data ?? [];
}

export async function getSchoolDomains(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_list_school_domains');
  if (error) fail('Could not load school email domains.');
  return data ?? [];
}

// KSEF project workspace (RLS: owners see their own, teachers see their students').
export async function getMyKsefProjects(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from('ksef_projects').select('id, title, level, category, updated_at')
    .eq('owner_id', session.profile.id).order('updated_at', { ascending: false });
  if (error) fail('Could not load your projects.');
  return data ?? [];
}

export async function getKsefProject(session, id) {
  if (session.mode === 'demo' || !isUuid(id)) return null;
  const supabase = await createClient();
  const { data: project } = await supabase.from('ksef_projects').select('id, owner_id, title, level, category, updated_at, shared_with_teacher').eq('id', id).maybeSingle();
  if (!project) return null;
  const [{ data: sections }, { data: scores }] = await Promise.all([
    supabase.from('ksef_sections').select('key, body, done').eq('project_id', id),
    supabase.from('ksef_scores').select('kind, scores, total, feedback').eq('project_id', id),
  ]);
  return { project, sections: sections ?? [], scores: scores ?? [] };
}

export async function getTeacherKsefProjects(session) {
  if (session.mode === 'demo') return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('teacher_ksef_projects');
  if (error) fail('Could not load student projects.');
  return data ?? [];
}

// Streams the institution has set up, with their class teacher and each grade's coordinator.
export async function getSchoolStreams(session, institutionId) {
  if (session.mode === 'demo') return { streams: [], coordinators: [] };

  const supabase = await createClient();
  const [streams, coordinators] = await Promise.all([
    supabase
      .from('school_streams')
      .select('id, grade_name, stream_name, stream_teachers(teacher_id, role, status, profiles:teacher_id(full_name))')
      .eq('institution_id', institutionId)
      .order('grade_name', { ascending: true })
      .order('stream_name', { ascending: true }),
    supabase
      .from('grade_coordinators')
      .select('grade_name, status, profiles:teacher_id(full_name)')
      .eq('institution_id', institutionId),
  ]);
  if (streams.error || coordinators.error) fail('Could not load your streams.');
  return { streams: streams.data ?? [], coordinators: coordinators.data ?? [] };
}

// The signed-in teacher's own stream assignments (pending and accepted).
export async function getMyStreamAssignments(session) {
  if (session.mode === 'demo') return [];

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('my_stream_assignments');
  if (error) fail('Could not load your streams.');
  return data ?? [];
}
