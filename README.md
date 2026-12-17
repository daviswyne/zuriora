# Zuriora

Education platform for students, teachers, institutions and publishers.

**Stack:** Next.js 15 (App Router, JavaScript), Tailwind CSS 3, Supabase (Auth, PostgreSQL, Storage), Vercel.

Honest status of what is built, tested and still open: `docs/STATUS.md`. Browser test list: `docs/TEST_CHECKLIST.md`.

## Run it on your computer

```
npm install      # do NOT run "npm audit fix --force": it upgrades Next/Tailwind to versions this project is not built for
copy .env.example .env.local     # then fill in the values (see below)
npm run dev                      # http://localhost:3000
npm test                         # unit tests (no database needed)
```

Without Supabase settings the site shows a "setup needed" page. There is no public demo mode.

## Set up Supabase (free tier)

1. Create a project at supabase.com.
2. SQL Editor: run every file in `supabase/migrations/`, in file-name order, each in full.
3. Project Settings, API: copy the project URL and the publishable (anon) key into `.env.local`.
4. Authentication, URL Configuration: set Site URL to your site address and add `<site>/auth/callback` to Redirect URLs.
5. Authentication, SMTP and Emails: see `docs/EMAIL_SETUP.md` before switching on Confirm email.

Never put a service-role or secret key in a `NEXT_PUBLIC_` variable. Nothing in Zuriora needs a service-role key.

## Going live

See `docs/DEPLOYMENT.md` and `docs/GO_ONLINE.md`. Secrets (AI key, anything private) go only in Vercel's environment variables and `.env.local`, never in git.

## Optional AI helper

Without an AI key the AI pages say the helper is switched off, and AI quizzes fall back to the question bank. To connect a service, create your own account with a provider, add its key to `.env.local` and Vercel as `OPENAI_API_KEY`, and set `OPENAI_BASE_URL` and `OPENAI_MODEL` if the provider is not OpenAI. Zuriora never buys anything. Limits per person (15 tutor questions an hour, 50 a day, 5 AI quizzes a day) are enforced by the database.

## Administrators

Administrator rights cannot be gained from inside the app: the `is_admin` column cannot be read or written by signed-in users (column privileges, tested). They are granted only by the site owner from the Supabase dashboard. Keep those steps in your own private notes, not in this repository.

## How it fits together

- **Library:** publishers upload books; an administrator approves them; files sit in private storage and open through 60-second links after an access check.
- **Learning:** quizzes are marked by the database and answers are never sent to the browser. Strict Class wording is firm but never insulting.
- **Community:** messaging only within a teacher's students or an institution; blocking and reports.
- **Premium:** switched on by hand by an administrator after payment; ends automatically on its end date. Online payment is not switched on.
- **Privacy:** users can download their data and delete their account.

## Database security tests (optional)

Needs PostgreSQL and `psql`, plus an empty scratch database whose name contains `test`:

```
TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/zuriora_test npm test
```
