# Status

Legend: **Verified** = checked by running it. **Written** = code exists but has not been run in a real browser/Supabase project.

## Phase 1
| Area | Status |
|---|---|
| `npm install`, `next build`, dev server, demo dashboards | Verified on a Windows machine (Next 15.5, Tailwind 3.4) |
| Registration + sign-in + profile row, student role, live Supabase project | Verified manually |
| Registration for teacher / institution / publisher roles | Written, not yet tested live (the teacher attempt failed only because the same email was reused) |
| Password reset, email confirmation | Written, not tested (Supabase's built-in email is rate-limited; custom SMTP not set up) |
| Phase 1 database security tests | Verified: 72 checks pass on PostgreSQL 16 |

## Phase 2: library
| Area | Status |
|---|---|
| Migration: books, buckets, approval functions, access rules, storage policies | Verified against PostgreSQL 16 with an emulated Supabase (67 + 1 checks). Never run on real Supabase Storage yet |
| Rule checks: skipping approval, reading restricted/paid files, uploading into another publisher's folder, self-approval, editing locked books | Verified (and a deliberately broken rule was caught by the tests) |
| Unit tests: search sanitising, prices, storage-path safety, book validation | Verified: 38 tests pass in total |
| Every page, route and action parses and all imports resolve (esbuild) | Verified |
| `next build` with the Phase 2 pages | **NOT run** (the build sandbox cannot reach npm). Run it before trusting this phase |
| Library search, book page, publisher "My books", admin review, uploads from the browser | **Written, not run in a browser** |

## Phase 3: learning
| Area | Status |
|---|---|
| Classes, assignments, quizzes, answer-key secrecy, database marking, attempt limits, Strict Class (start, practice, retest, recovery, fresh slate), flashcard schedule, 75 starter questions | Verified against PostgreSQL 16 with an emulated Supabase (230+ checks). Deliberately broken rules (marking, 60% threshold) were caught by the tests |
| Quiz-text parser, flashcard parser, answer collection, wording rules | Verified: unit tests |
| Pages and actions parse and all imports resolve | Verified (esbuild) |
| Practice quiz, taking a quiz, results, flashcard study, teacher classes/quizzes/assignments, institution reports | **Written, not run in a browser** |

## Phase 4: community
| Area | Status |
|---|---|
| Who may message whom, blocking, reporting with snapshot, read receipts, rate limit, read-only after a relationship ends | Verified on PostgreSQL 16 (about 90 checks) |
| Points ledger (no double pay, 100/day cap, only bank/teacher/Strict quizzes, only students), achievements, streaks, competitions and leaderboards (names respect the opt-out, early attempts ignored) | Verified on PostgreSQL 16. Broken rules (cap, blocking, teacher points) were caught |
| Daily encouragement and optional verse wording | Verified: unit tests (no shaming words; verse note says marks are not a punishment or judgment from God; verse is off by default) |
| Messages, Rewards, competition pages, admin reports queue | **Written, not run in a browser** |
| Not built | Competition prizes, student-to-student messaging (deliberately off), content filtering of message text (reports and blocks are the safety tools), real-time updates (pages refresh on load) |

## Phase 5: AI
| Area | Status |
|---|---|
| Per-person limits (15/hour, 50/day, 5 quizzes/day), count-only storage, role check | Verified on PostgreSQL 16 |
| Prompt building, key handling, error mapping (key never in errors), timeout, AI-quiz validation, recommendations | Verified: unit tests with a fake network |
| **A real call to OpenAI** | **Never run.** No key was available and nothing was bought. Test it yourself with a small spending limit |
| AI page and actions | Written, not run in a browser. Without a key it shows labelled built-in answers |

## Phase 6: Premium plan (paywall)
* **Built:** a Free and a Premium plan. Premium unlocks higher AI limits (free 3/hour, 5/day, 1 AI quiz/day; Premium 15/hour, 50/day, 5 AI quizzes/day), paid library books, and class progress reports (a class is covered when its teacher or its institution owner is Premium). Everything else, including Strict Class, quizzes, flashcards, messaging and free books, stays free.
* **How Premium is switched on:** by hand. After someone pays you outside the app, an administrator enters their email and a number of days on the Admin page. Online payment (M-Pesa, Stripe) is NOT built or switched on.
* **Safety:** clients can only read their own plan; only the administrator functions write it; every grant and revoke is logged; limits and locks are enforced in the database, so the browser cannot unlock anything.
* **Tested:** 34 new database checks (plan can't be self-granted, expiry, extend, revoke, AI tiers, report lock, paid-book file access) and 8 unit tests. The pages compile; they have not been clicked through in a browser yet.
* **Not built:** automatic payment, receipts, refunds, automatic expiry emails, per-role prices, free trials.

## Legal pages
* **Added:** Terms of Use, Privacy Policy, Cookies, Acceptable Use and Publisher Terms (from the supplied legal pack), a footer with links on every page, and two required boxes on sign-up (agree to Terms and Privacy; 18+ or a parent/guardian knows). When and which version was accepted is saved with the account.
* **You must do before real users sign up:** fill in your name, town and support email in `lib/legal.js`, register with the Office of the Data Protection Commissioner, and have a Kenyan lawyer review the pages. They are a draft, not legal advice. See `docs/LEGAL_CHECKLIST.md`.
* **Corrected from the pack:** the Privacy page now says only the NUMBER of AI requests is stored, not the question text.
* Not tested in a browser yet.

## Pilot results
* **Added:** Admin → Pilot results. Anonymous per-student before/after averages, Strict Class recovery numbers, and a CSV download, for the project report. Students appear as S1, S2, ... with no names or emails; the database function is administrator-only and read-only.
* **Tested:** 7 new database checks and 5 unit tests. Not clicked through in a browser yet.
* The page states its own limits: a small pilot with no comparison group cannot prove cause.
* Guides added: `docs/PILOT_PLAN.md`, `docs/EMAIL_SETUP.md`, `docs/GO_ONLINE.md`.

## Known limits
* A PDF opened by a reader can be saved by them; this is access control, not copy protection.
* Upload type checks use the declared file type; the administrator's review is the content check.
* Online payments and sales are not built. Paid books are readable by Premium members (switched on by an administrator); everyone else sees the free preview.
* Emails use Supabase's built-in sender until custom SMTP is configured.
* AI answers can be wrong. The pages say so, but a teacher should still check important work.
* `next build` has **not** been run since Phase 1. Run it first (see the checklist) and report any error.
* Times on leaderboards and streaks use UTC days.

## Not started
Online payments (deliberately off; Premium is switched on by hand), custom email (SMTP) setup, legal review by a lawyer, a content review of the question bank by a teacher, accessibility testing with real assistive technology, load testing.


## Clean launch pass (v6)
- Built, tested (94 app checks pass): demo mode is OFF for real visitors. If Supabase is not set, the site shows "not ready yet", never sample data. Developers can opt in with ZURIORA_ALLOW_DEMO=true.
- Built, tested: the AI helper no longer invents built-in answers. Without an OpenAI key it says it is not switched on. AI quizzes use the question bank in that case.
- Built: Disclaimer page, Contact and support page, disclaimer line in the footer. Support email comes from NEXT_PUBLIC_SUPPORT_EMAIL.
- Not tested in a live browser: all of the above pages.
- Needs the owner: an OpenAI API key (OPENAI_API_KEY, paid, owner's decision), working SMTP for emails, then turn Confirm email on, and set NEXT_PUBLIC_SUPPORT_EMAIL.


## v8: privacy, expiry notices, language, bot check
Built and tested (101 app checks pass, including 400 database checks on a scratch copy):
- Premium ending: access stops by itself on the end date (database rule, tested). New: warning banner in the last 7 days, "Premium has ended" message on the Premium page.
- Download my data (JSON) and Delete my account (type DELETE). Database functions `export_my_data` and `delete_my_account` are applied to the live project. Administrators, publishers, institutions and teachers with classes are sent to support instead (so no files or classes are orphaned).
- Kiswahili for the main screens (home, sign in, register, navigation, student welcome, footer). Everything else stays English. Wording needs a fluent speaker to read it.
- Report a problem link on every dashboard page, first-login welcome tour (shows once per browser).
- Optional sign-up bot check (Cloudflare Turnstile): code is in, off until you set NEXT_PUBLIC_TURNSTILE_SITE_KEY AND turn on CAPTCHA in Supabase with the same provider.

Not tested in a live browser: all the pages above, the tour, the language switch, and the Turnstile widget (needs your keys).
Not built: online payment, SMS, push notifications, translation of quizzes, AI replies, legal pages and the progress section on the home page.

## v10: nobody can pick a teacher, institution or publisher account for themselves

**The loophole that was closed.** Sign-up used to copy the account type the person asked for, so anyone could become a teacher (and create "teacher" quizzes that earn points) by choosing it, or by calling the sign-up service directly with `role = teacher`. Hiding the choice in the form would not have helped, so the fix is in the database.

**Now.** Every new account is a Student. Choosing Teacher, Institution or Publisher at sign-up, or later on `/dashboard/apply`, only records a request with the person's school or organisation (and optional phone and note). An administrator approves or rejects it on the Admin page. Approving is the only way a role changes (`admin_review_role_request`, administrators only, cannot approve your own request, refuses a student still in a class or institution until they leave). Rejections need a reason the person can read.

**Tested.** Database: `tests/db/phase10_roles.sql` (sign-up tricks for teacher and admin, direct writes refused, privacy of requests, queue, approve, reject, double review, self-approval, student-in-class). Unit tests: `tests/roles.test.js`, `tests/validation.test.js`. Applied to the live project and checked there with read-only queries (sign-up forces student, no direct write access, no anonymous access, RLS on).

**Not yet checked in a browser:** the new sign-up fields, the Apply page, the "waiting for review" banner and the Admin approval list. Add them to your click-through (TEST_CHECKLIST section H).

**Your part.** Decide how you check a request before approving it (a phone call to the school is the strongest check). The admin page only shows what the person typed.

**Not covered:** Swahili wording for the new text; emailing people when a request is decided (they see the result on their dashboard).

## v11: security audit (December 2026)
Audited: all 33 tables (RLS on, anon has no table rights), column grants, storage buckets (private), server actions (all guarded), redirects, headers, definer functions (all set search_path).
Fixed: trigger helper functions no longer callable over the API; joining schools capped at 5 open requests per person; added Content-Security-Policy and Strict-Transport-Security headers (CSP still allows inline scripts, which Next.js needs without nonces).
Not code: turn on "leaked password protection" in Supabase Authentication settings if your plan allows. Join codes are 8 hex characters and need owner approval.
Not tested: CSP in a real browser (check the console for blocked resources after deploy, especially Turnstile if used).

## v12: easier, safer account approvals
Applicants can add a proof link (school website, staff page). The admin queue shows whether the school name matches an institution on Zuriora and opens the proof link. Approving AND rejecting both need a short "how I checked" note, saved with the decision.
Migration: 20261111000000_phase12_request_proof.sql (drops and recreates request_role and admin_list_role_requests, so Supabase asks you to confirm).
Not built (suggested next): parent or teacher confirmation for under-18 sign-ups, school-email auto-approval, institution owners vouching for teachers.

## v13: trust and safety (migration 20261112000000_phase13_trust.sql)
- Under-18 box at sign-up (self-declared). Unconfirmed minors cannot message anyone; their class teacher, school owner or an administrator confirms them. The flag and the confirmation cannot be written by users.
- Schools can vouch for a teacher who names their school. This only adds a badge for the administrator; it never approves.
- Administrator keeps a list of approved school email domains. A Teacher request is approved automatically only at the moment the person first confirms their email by clicking the link (not at sign-up), only for Teacher, and never for public email services. Requires Confirm email to be ON, otherwise nobody gets automatic approval (safe fallback).
- Limits: under-18 is self-declared (a child can skip the box); no parent accounts yet; domain approval only covers people who confirm their email after sign-up.

## Legal text updated 16 December 2026
Privacy, Terms and Acceptable Use now cover: account requests and proof links, under-18 confirmation, school vouching, automatic teacher approval on approved school email domains, and false-identity rules. This is drafted text, not legal advice: have a Kenyan lawyer or the ODPC guidance check it, and register with the ODPC if required.

## v15: KSEF project workspace (migration 20261113000000_phase14_ksef.sql)
Student projects page, report sections, 80-mark self score, teacher read-and-score with feedback. See docs/KSEF.md. Rubric and categories come from public secondary sources and are NOT verified against official documents. Not tested in a browser.

## v16: website tour (public/tour.html)
A 50-second animated tour at /tour.html: students, KSEF projects, teachers, schools, publishers, Premium and safety, then "Create your free account" (opens /register) and "I already have an account" (opens /login). Linked from the home page. Self-contained file (no outside hosts, so the site security policy allows it). Edit the wording directly in public/tour.html. Not tested on real phones; test on a slow connection.
