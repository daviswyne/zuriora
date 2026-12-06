import Link from 'next/link';
import DemoLock from '@/components/DemoLock';
import { Alert, Badge, Card, CardTitle, EmptyState, LinkButton, PageHeader } from '@/components/ui';
import { getMyBooks, getMyPublisher } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { BOOK_STATUS, accessSummary } from '@/lib/library';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'My books' };

export default async function PublisherBooksPage() {
  const session = await requireRole('publisher');
  const [publisher, books] = await Promise.all([getMyPublisher(session), getMyBooks(session)]);

  return (
    <>
      <PageHeader
        title="My books"
        description="Add a book, upload its files, then send it for review. Approved books appear in the library."
      >
        {publisher ? <LinkButton href="/dashboard/publisher/books/new">Add a book</LinkButton> : null}
      </PageHeader>

      {!publisher ? (
        <Alert tone="warning">
          Create your <Link href="/dashboard/publisher" className="font-semibold underline">publisher profile</Link> first,
          then you can add books.
        </Alert>
      ) : (
        <Card>
          <CardTitle title={`${books.length} book${books.length === 1 ? '' : 's'}`} />
          {books.length === 0 ? (
            <EmptyState title="You have not added a book yet">Choose “Add a book” to start.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100">
              {books.map((book) => {
                const status = BOOK_STATUS[book.status] ?? BOOK_STATUS.draft;
                return (
                  <li key={book.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                    <div className="min-w-0">
                      <Link
                        href={session.mode === 'live' ? `/dashboard/publisher/books/${book.id}` : `/dashboard/library/${book.id}`}
                        className="font-semibold text-slate-900 hover:text-brand-700"
                      >
                        {book.title}
                      </Link>
                      <p className="text-sm text-slate-600">
                        {book.author} · {book.grade_level} · {book.subject} · {accessSummary(book)}
                      </p>
                      <p className="text-xs text-slate-500">Updated {formatDate(book.updated_at)}</p>
                      {book.status === 'rejected' && book.review_note ? (
                        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                          <strong>Reviewer note:</strong> {book.review_note}
                        </p>
                      ) : null}
                    </div>
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
      {session.mode === 'demo' ? (
        <div className="mt-6">
          <DemoLock what="Adding and editing books">{null}</DemoLock>
        </div>
      ) : null}
    </>
  );
}
