import Link from 'next/link';
import BookCard from '@/components/BookCard';
import { Card, EmptyState, PageHeader, buttonClasses } from '@/components/ui';
import { getCoverUrls, getLibraryPublishers, searchBooks } from '@/lib/data';
import { ACCESS_TYPES, GRADES, PAGE_SIZE, SUBJECTS } from '@/lib/library';
import { requireSession } from '@/lib/session';
import { parseLibraryFilters } from '@/lib/validation';

export const metadata = { title: 'Library' };

const selectClasses =
  'block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus:border-brand-600';

function pageHref(filters, page) {
  const params = new URLSearchParams();
  for (const key of ['q', 'grade', 'subject', 'access', 'publisher']) {
    if (filters[key]) params.set(key, filters[key]);
  }
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return `/dashboard/library${query ? `?${query}` : ''}`;
}

export default async function LibraryPage({ searchParams }) {
  const session = await requireSession();
  const filters = parseLibraryFilters(await searchParams);
  const [{ books, total }, publishers] = await Promise.all([
    searchBooks(session, filters),
    getLibraryPublishers(session),
  ]);
  const covers = await getCoverUrls(session, books);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = Boolean(filters.q || filters.grade || filters.subject || filters.access || filters.publisher);

  return (
    <>
      <PageHeader
        title="Digital library"
        description="Search textbooks by title, author, topic, grade, subject or publisher."
      />

      <Card className="mb-8">
        <form method="get" action="/dashboard/library" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-4">
            <label htmlFor="q" className="mb-1 block text-sm font-medium text-slate-800">
              Search
            </label>
            <input
              id="q"
              name="q"
              type="search"
              maxLength={60}
              defaultValue={filters.q}
              placeholder="Title, author or topic"
              className={selectClasses}
            />
          </div>
          <div>
            <label htmlFor="grade" className="mb-1 block text-sm font-medium text-slate-800">
              Grade
            </label>
            <select id="grade" name="grade" defaultValue={filters.grade} className={selectClasses}>
              <option value="">All grades</option>
              {GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="subject" className="mb-1 block text-sm font-medium text-slate-800">
              Subject
            </label>
            <select id="subject" name="subject" defaultValue={filters.subject} className={selectClasses}>
              <option value="">All subjects</option>
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="publisher" className="mb-1 block text-sm font-medium text-slate-800">
              Publisher
            </label>
            <select id="publisher" name="publisher" defaultValue={filters.publisher} className={selectClasses}>
              <option value="">All publishers</option>
              {publishers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="access" className="mb-1 block text-sm font-medium text-slate-800">
              Access
            </label>
            <select id="access" name="access" defaultValue={filters.access} className={selectClasses}>
              <option value="">Any access</option>
              {ACCESS_TYPES.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
            <button type="submit" className={buttonClasses('primary')}>
              Search
            </button>
            {hasFilters ? (
              <Link href="/dashboard/library" className={buttonClasses('secondary')}>
                Clear filters
              </Link>
            ) : null}
          </div>
        </form>
      </Card>

      <p className="mb-4 text-sm text-slate-600" aria-live="polite">
        {total === 0 ? 'No books found' : `${total} book${total === 1 ? '' : 's'} found`}
      </p>

      {books.length === 0 ? (
        <EmptyState title={hasFilters ? 'No books match your search' : 'The library is empty for now'}>
          {hasFilters ? 'Try different words or clear the filters.' : 'Published textbooks will appear here once publishers add them.'}
        </EmptyState>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {books.map((book) => (
            <li key={book.id}>
              <BookCard book={book} coverUrl={covers[book.cover_path]} href={`/dashboard/library/${book.id}`} />
            </li>
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-8 flex items-center justify-between">
          {filters.page > 1 ? (
            <Link href={pageHref(filters, filters.page - 1)} className={buttonClasses('secondary')}>
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-slate-600">
            Page {filters.page} of {pages}
          </span>
          {filters.page < pages ? (
            <Link href={pageHref(filters, filters.page + 1)} className={buttonClasses('secondary')}>
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </>
  );
}
