# Sign-up emails that do not run out (Gmail as the sender)

Supabase's built-in email sender is only for testing: it sends very few emails an hour, so sign-ups can fail during a demo. Using a Gmail address as the sender fixes that (Gmail allows roughly 500 emails a day, plenty for a school pilot). It costs nothing.

Menu names in Google and Supabase change now and then. If a label is slightly different, look for the closest one.

## 1. Make a Gmail "app password" (you do this; never share it with anyone, including me)
1. Use a Gmail address just for Zuriora if you can (for example zuriora.app@gmail.com).
2. Google Account → **Security** → turn on **2-Step Verification**.
3. Google Account → search for **App passwords** → create one named `Zuriora`.
4. Google shows a 16-letter code once. Copy it somewhere private.

## 2. Put it into Supabase
1. Supabase dashboard → your project → **Authentication** → **Emails** (or Project Settings → Authentication) → **SMTP Settings**.
2. Turn on **Enable custom SMTP** and fill in:
   * Sender email: your Gmail address
   * Sender name: Zuriora
   * Host: `smtp.gmail.com`
   * Port: `465`
   * Username: your Gmail address
   * Password: the 16-letter app password
3. Save.

## 3. Check it
1. Register a new test account with an email you can open.
2. The confirmation email should arrive within a minute (look in Spam too).
3. If it does not, Authentication → Logs shows the error. Wrong password and "less secure" settings are the usual causes.

## Notes
* Authentication → **Rate Limits** lets you raise how many sign-up emails are allowed per hour once custom SMTP is on.
* If you later put the site online, use a proper sender address on your own domain.
