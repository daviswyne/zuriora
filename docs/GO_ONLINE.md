# Putting Zuriora online (Vercel, free "Hobby" plan)

You need your own accounts. Do not buy anything: the free plans are enough for a pilot. Never put `.env.local` or any key in GitHub (the project already ignores it).

## 1. GitHub
1. Make a free account at github.com and create a **private** repository named `zuriora`.
2. Upload the project folder contents (the folder with `package.json`). Do NOT upload `node_modules` or `.env.local`. The easiest way for a beginner is **GitHub Desktop** (desktop.github.com): "Add local repository" → choose your `zuriora` folder → Publish repository → keep "Keep this code private" ticked.

## 2. Vercel
1. Go to vercel.com → sign up with GitHub → **Add New… → Project** → pick `zuriora` → Import.
2. Framework should show **Next.js**. Open **Environment Variables** and add:
   * `NEXT_PUBLIC_SUPABASE_URL` (same as your `.env.local`)
   * `NEXT_PUBLIC_SUPABASE_ANON_KEY` (same)
   * `NEXT_PUBLIC_SITE_URL` = leave as `https://example.com` for now
   * Optional: `PREMIUM_PRICE_TEXT`, `PREMIUM_PAY_INSTRUCTIONS`
   * Leave `OPENAI_API_KEY` out unless you decide to pay for real AI.
3. Click **Deploy**. When it finishes, Vercel gives you an address like `https://zuriora-xxxx.vercel.app`.
4. Go to Project → Settings → Environment Variables, change `NEXT_PUBLIC_SITE_URL` to that address, then Deployments → **Redeploy**.

## 3. Tell Supabase the new address
Supabase → Authentication → **URL Configuration**:
* Site URL: your Vercel address
* Redirect URLs: add `https://YOUR-ADDRESS.vercel.app/auth/callback`

## 4. Check
Open the address on a phone, register, confirm the email, sign in. Then fill in `lib/legal.js` (your name, town, email) and redeploy before inviting real users.
