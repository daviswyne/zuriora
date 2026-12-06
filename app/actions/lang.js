'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { LANG_COOKIE, normaliseLang } from '@/lib/i18n';
import { safeRedirectPath } from '@/lib/roles';

export async function setLanguageAction(formData) {
  const lang = normaliseLang(formData.get('lang'));
  (await cookies()).set(LANG_COOKIE, lang, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', httpOnly: false });
  redirect(safeRedirectPath(formData.get('back'), '/'));
}
