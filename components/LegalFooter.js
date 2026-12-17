import Link from 'next/link';
import { LEGAL, LEGAL_LINKS } from '@/lib/legal';
import { getLang } from '@/lib/lang';
import { tr } from '@/lib/i18n';

export default async function LegalFooter() {
  const lang = await getLang();
  return (
    <footer className="mt-12 border-t bg-white px-4 py-6 text-sm text-slate-600">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <p>© {new Date().getFullYear()} {LEGAL.product}</p>
        <nav className="flex flex-wrap gap-x-4 gap-y-1">
          {LEGAL_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="underline hover:text-brand-700">{l.label}</Link>
          ))}
        </nav>
      </div>
      <p className="mx-auto mt-3 max-w-5xl text-xs text-slate-500">
        {tr(lang, 'footer.note')}{' '}
        <Link href="/disclaimer" className="underline">{tr(lang, 'footer.read')}</Link>.
      </p>
    </footer>
  );
}
