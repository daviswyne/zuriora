import { setLanguageAction } from '@/app/actions/lang';
import { getLang } from '@/lib/lang';
import { tr } from '@/lib/i18n';

// A small English / Kiswahili button. `back` is where to return after switching.
export default async function LanguageSwitch({ back = '/' }) {
  const lang = await getLang();
  const next = lang === 'sw' ? 'en' : 'sw';
  return (
    <form action={setLanguageAction}>
      <input type="hidden" name="lang" value={next} />
      <input type="hidden" name="back" value={back} />
      <button type="submit" lang={next} className="rounded-lg px-2 py-1.5 text-sm font-medium text-slate-700 underline hover:bg-slate-100">
        {tr(lang, 'lang.switch')}
      </button>
    </form>
  );
}
