# Deploying to Vercel

1. Push the repo to GitHub (`.env*` files are git-ignored; only `.env.example` is committed).
2. In Supabase, run the five migrations in order (see README).
3. Vercel -> Add New Project -> import the repo (framework: Next.js, defaults are fine).
4. Add environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL` (your Vercel URL).
5. Optional, only if you decide to pay for AI: `OPENAI_API_KEY` (and `OPENAI_MODEL`). Never prefix it with `NEXT_PUBLIC_`.
6. In Supabase -> Authentication -> URL Configuration, set Site URL to the Vercel URL and add `https://<your-domain>/auth/callback` as a redirect URL.
7. Deploy. Free tiers are enough for testing.

Before real users:
* Turn "Confirm email" back on and set up custom SMTP (Supabase's built-in email is heavily rate limited).
* Create at least one administrator (README) and test the reports queue.
* Set a spending limit in your AI provider account.
* Online payments are NOT built or switched on. Premium is switched on by an administrator on the Admin page. Set PREMIUM_PRICE_TEXT and PREMIUM_PAY_INSTRUCTIONS (optional) to tell people how to pay you.
* Have a teacher or school review the messaging rules and the content of the question bank before use with children, and write a privacy notice appropriate to your country.


## Before you switch on Confirm email
1. Supabase > Authentication > URL Configuration: set Site URL to your real address (not localhost). Keep http://localhost:3000 in the redirect list while testing.
2. Supabase > Authentication > SMTP Settings: save your sender (Gmail uses smtp.gmail.com, port 465, an app password). Send yourself a test.
3. Set NEXT_PUBLIC_SUPPORT_EMAIL in .env.local and in Vercel.
4. Optional: Cloudflare Turnstile. Create a free widget, put the SITE key in NEXT_PUBLIC_TURNSTILE_SITE_KEY, and put the SECRET key only in Supabase > Authentication > Attack Protection. If you turn CAPTCHA on in Supabase but not here (or the other way round), sign-up fails.
5. Turn Confirm email on, then register a test account with another address.
