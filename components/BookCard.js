import Link from 'next/link';
import { Badge } from '@/components/ui';
import { accessSummary } from '@/lib/library';

const ACCESS_TONES = { free: 'green', restricted: 'blue', paid: 'amber' };

// Cover with a plain blue fallback, so books without a cover still look tidy.
export function BookCover({ book, coverUrl, className = '' }) {
  if (coverUrl) {
    return (
      // Signed storage URLs change on every request, so next/image caching would not help.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={coverUrl} alt={`Cover of ${book.title}`} loading="lazy" className={`object-cover ${className}`} />
    );
  }
  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-center bg-gradient-to-br from-brand-600 to-brand-800 p-4 text-center text-sm font-semibold leading-snug text-white ${className}`}
    >
      {book.title}
    </div>
  );
}

export default function BookCard({ book, coverUrl, href }) {
  return (
    <Link
      href={href}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-brand-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600"
    >
      <BookCover book={book} coverUrl={coverUrl} className="aspect-[3/4] w-full" />
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="font-semibold leading-snug text-slate-900 group-hover:text-brand-700">{book.title}</h3>
        <p className="text-sm text-slate-600">{book.author}</p>
        <p className="text-xs text-slate-500">
          {book.grade_level} · {book.subject}
          {book.topic ? ` · ${book.topic}` : ''}
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
          <Badge tone={ACCESS_TONES[book.access_type] ?? 'slate'}>{accessSummary(book)}</Badge>
        </div>
      </div>
    </Link>
  );
}
