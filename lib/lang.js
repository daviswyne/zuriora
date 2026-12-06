import { cookies } from 'next/headers';
import { LANG_COOKIE, normaliseLang } from '@/lib/i18n';

// Server only: the visitor's language from a plain cookie (no personal data).
export async function getLang() {
  try {
    return normaliseLang((await cookies()).get(LANG_COOKIE)?.value);
  } catch {
    return 'en';
  }
}
