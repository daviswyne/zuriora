# Zuriora

Education platform for students, teachers, institutions and publishers.

* **Phase 1:** project setup, database + security policies, authentication, four role dashboards.
* **Phase 2:** digital textbook library, publisher uploads, administrator approval.
* **Phase 3:** classes, assignments, quizzes (marked by the database), flashcards, Strict Class, progress.
* **Phase 4:** private messaging with blocking and reports, points, achievements, class competitions, daily encouragement.
* **Phase 5:** AI Tutor, Homework Helper and AI quizzes (server-side, rate limited, with a built-in fallback when no key is set).
* **Phase 6:** Free and Premium plans. An administrator switches Premium on by hand after someone pays; online payment is not switched on.

Everything is written and tested at the database and unit-test level. **Phases 2 to 5 have not yet been run in a browser against a real Supabase project.** See `docs/STATUS.md` and `docs/TEST_CHECKLIST.md`.

## Stack
Next.js 15 (App Router, JavaScript) · Tailwind CSS 3 · Supabase (Auth, PostgreSQL, Storage) · Vercel.

## Run it

```bash
npm install            # do NOT run "npm audit fix --force": it upgrades Next/Tailwind to versions this project is not built for
cp .env.example .env.local     # leave the Supabase values empty for DEMO MODE
npm run dev                    # http://localhost:3000
npm test                       # unit tests (no database needed)
```

### Demo mode
With no Supabase variables set, the app shows sample data for each role, including a sample library. It is read-only: nothing is saved, files cannot be opened and sign-up is off.

### Real mode (Supabase free tier)
1. Create a project at supabase.com.
2. SQL Editor → run, **in this order**, each file in full:
   1. `supabase/migrations/20261022000000_phase1_core.sql`
   2. `supabase/migrations/20261101000000_phase2_library.sql` (also creates two private storage buckets, `book-files` and `book-assets`)
   3. `supabase/migrations/20261102000000_phase3_learning.sql` (includes 75 starter practice questions)
   4. `supabase/migrations/20261103000000_phase4_community.sql`
   5. `supabase/migrations/20261104000000_phase5_ai.sql`
3. Project Settings → API: copy the project URL and the anon / publishable key into `.env.local`.
4. Authentication → URL Configuration: set Site URL to `NEXT_PUBLIC_SITE_URL`, add `<site>/auth/callback` to Redirect URLs.
5. For testing only, you may switch off Authentication → Providers → Email → "Confirm email". Switch it back on before launch.
6. Restart `npm run dev` and register an account for each role (one email per account).

Never put a service-role or secret key in a `NEXT_PUBLIC_` variable. Nothing in Zuriora needs a service-role key.

### Turn on the AI helper (optional, costs money, only when YOU decide)
Without a key, the AI pages show clearly labelled built-in answers and AI quizzes fall back to the question bank. To connect a real AI service, you create your own OpenAI account and add billing there (Zuriora never buys anything). Then put the key in `.env.local` (and in Vercel's environment variables) as `OPENAI_API_KEY=...`. Optionally set `OPENAI_MODEL`. The key stays on the server. Each person is limited to 15 tutor/homework questions an hour, 50 a day and 5 AI quizzes a day, enforced by the database, which also caps your bill. Set a monthly spending limit in your OpenAI account as well.

### Make yourself an administrator
Administrators review books and verify publishers. There is no sign-up path to this, on purpose. In the Supabase SQL Editor run, with your own email:

```sql
update public.profiles
   set is_admin = true
 where id = (select id from auth.users where email = 'you@example.com');
```

Sign out and in again; an **Admin** link appears. An administrator cannot approve a book they own.

## How the library works
1. A **publisher** creates a profile, adds a book (details, rights confirmation), uploads the PDF (and optionally a cover and a free preview), and submits it.
2. An **administrator** opens the file, then approves it (it appears in the library) or sends it back with a note.
3. **Readers** search by title, author, topic, grade, subject, publisher and access type. Access rules:
   * **Free**: any signed-in user can open the book.
   * **Institution members only**: active students/teachers of an institution, and institution owners.
   * **Paid**: the free preview for everyone; the full book for Premium members. Online payments are NOT switched on.
4. Approved books are frozen; a publisher must withdraw one to edit it, and it is reviewed again.

Files are in private buckets and are opened through 60-second links created after a sign-in check. The database decides who can read each file.

## Learning, community and AI in short
* **Quizzes:** answers are never sent to a student's browser. The database marks the quiz and keeps a snapshot of each answer.
* **Strict Class:** opens when the last 3 scores average below 60%, or drop 15 points or more. Practise weak topics, then pass a retest with 70% or more. Wording is firm but never insulting.
* **Messaging:** only teacher and their students, institution and its members, or two teachers of one institution. Students cannot message each other. Either person can block; any message can be reported to an administrator.
* **Points:** from the bank, teacher and Strict Class quizzes only, once per quiz, 100 a day at most. Teachers' own quizzes, self-made quizzes and AI quizzes earn nothing.
* **Daily encouragement:** short and kind. An optional Bible verse appears only if the student turns it on, with a note that marks are not a punishment or judgment from God.

## Database security tests (optional)
Needs PostgreSQL and `psql`, plus an **empty** scratch database whose name contains `test`:

```bash
TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/zuriora_test npm test
```

## Status (honest)
See `docs/STATUS.md`.
