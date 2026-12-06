import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import ActionButton from '@/components/ActionButton';
import ActionForm from '@/components/ActionForm';
import BookUploader from '@/components/BookUploader';
import { bookFields } from '@/components/bookFields';
import { Alert, Badge, Card, CardTitle, LinkButton, PageHeader } from '@/components/ui';
import { deleteBookAction, submitBookAction, updateBookAction, withdrawBookAction } from '@/app/actions/books';
import { getBook } from '@/lib/data';
import { BOOK_STATUS, canSubmit, isEditable, submissionChecklist } from '@/lib/library';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Manage book' };

export default async function ManageBookPage({ params }) {
  const session = await requireRole('publisher');
  if (session.mode === 'demo') redirect('/dashboard/publisher/books');

  const { id } = await params;
  const book = await getBook(session, id);
  if (!book || book.owner_id !== session.user.id) notFound();

  const status = BOOK_STATUS[book.status] ?? BOOK_STATUS.draft;
  const editable = isEditable(book);
  const checklist = submissionChecklist(book);

  return (
    <>
      <p className="mb-4 text-sm">
        <Link href="/dashboard/publisher/books" className="font-medium text-brand-700 hover:underline">
          ← My books
        </Link>
      </p>
      <PageHeader title={book.title} description={`${book.author} · ${book.grade_level} · ${book.subject}`}>
        <Badge tone={status.tone}>{status.label}</Badge>
      </PageHeader>

      {book.status === 'rejected' && book.review_note ? (
        <div className="mb-6">
          <Alert tone="warning">
            <strong>Changes requested:</strong> {book.review_note}
          </Alert>
        </div>
      ) : null}
      {book.status === 'submitted' ? (
        <div className="mb-6">
          <Alert tone="info">This book is waiting for an administrator. You can withdraw it to edit it again.</Alert>
        </div>
      ) : null}
      {book.status === 'approved' ? (
        <div className="mb-6">
          <Alert tone="success">
            This book is published. To change it, withdraw it first; it will need a new review before it comes back.
          </Alert>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardTitle title="Book details" description={editable ? undefined : 'Locked while the book is waiting for review or published.'} />
            {editable ? (
              <ActionForm
                action={updateBookAction}
                fields={bookFields(book)}
                hidden={{ bookId: book.id }}
                submitLabel="Save changes"
              />
            ) : (
              <p className="text-sm text-slate-600">Withdraw the book to edit these details.</p>
            )}
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardTitle title="Files" description="Files are stored privately. Readers can open them only if the access rules allow it." />
            <div className="space-y-3">
              <BookUploader bookId={book.id} userId={session.user.id} kind="file" hasFile={Boolean(book.file_path)} locked={!editable} />
              <BookUploader bookId={book.id} userId={session.user.id} kind="preview" hasFile={Boolean(book.preview_path)} locked={!editable} />
              <BookUploader bookId={book.id} userId={session.user.id} kind="cover" hasFile={Boolean(book.cover_path)} locked={!editable} />
            </div>
          </Card>

          <Card>
            <CardTitle title="Publish" />
            <ul className="mb-4 space-y-1.5 text-sm">
              {checklist.map((item) => (
                <li key={item.label} className="flex items-start gap-2">
                  <span aria-hidden="true">{item.done ? '✓' : '○'}</span>
                  <span className={item.done ? 'text-slate-700' : 'font-medium text-slate-900'}>
                    {item.label}
                    <span className="sr-only">{item.done ? ' (done)' : ' (not done yet)'}</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-3">
              {editable ? (
                <ActionButton
                  action={submitBookAction}
                  hidden={{ bookId: book.id }}
                  label={book.status === 'rejected' ? 'Resubmit for review' : 'Submit for review'}
                  pendingLabel="Submitting…"
                  variant="primary"
                />
              ) : null}
              {['submitted', 'approved'].includes(book.status) ? (
                <ActionButton
                  action={withdrawBookAction}
                  hidden={{ bookId: book.id }}
                  label="Withdraw"
                  confirm={book.status === 'approved' ? 'Withdrawing hides the book from the library until it is approved again. Continue?' : undefined}
                />
              ) : null}
            </div>
            {editable && !canSubmit(book) ? (
              <p className="mt-3 text-xs text-slate-600">Finish the checklist, save your details, then submit.</p>
            ) : null}
          </Card>

          {editable ? (
            <Card>
              <CardTitle title="Delete this book" description="This removes the book and its files for good." />
              <ActionButton
                action={deleteBookAction}
                hidden={{ bookId: book.id }}
                label="Delete book"
                variant="danger"
                confirm="Delete this book and its files? This cannot be undone."
              />
            </Card>
          ) : null}

          {book.status === 'approved' ? (
            <LinkButton href={`/dashboard/library/${book.id}`} variant="secondary">
              View in the library
            </LinkButton>
          ) : null}
        </div>
      </div>
    </>
  );
}
