'use client';

import Script from 'next/script';

// Cloudflare Turnstile "are you a person" check. Shows only when
// NEXT_PUBLIC_TURNSTILE_SITE_KEY is set. The widget adds a hidden field named
// cf-turnstile-response to the surrounding form; the server passes it to Supabase,
// which checks it with the secret key you saved in the Supabase dashboard.
export default function Captcha() {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!siteKey) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" async defer />
      <div className="cf-turnstile" data-sitekey={siteKey} data-theme="light" />
    </>
  );
}
