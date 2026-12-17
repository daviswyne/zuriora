import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BookCover } from '@/components/BookCard';
import { Alert, Badge, Card, CardTitle, LinkButton, buttonClasses } from '@/components/ui';
import { BOOK_STATUS, accessSummary, formatPrice } from '@/lib/library';
import { getBook, getCoverUrls, getMyMemberships, getMyPlan } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { requireSession } from '@/lib/session';

export const metadata = { title: 'Book' };

function Detail({ label, children }) {
  if (!children) return null;
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-slate-900">{children}</dd>
    </div>
  );
}

export default async function BookPage({ params, searchParams }) {
  const session = await requireSession();
  const { id } = await params;
  const query = await searchParams;
  const book = await getBook(session, id);
  if (!book) notFound();

  const covers = await getCoverUrls(session, [book]);
  const isOwner = book.owner_id === session.user.id;
  const published = book.status === 'approved';

  // The database is the real gatekeeper for files; this only decides which
  // message and buttons to show.
  let institutionAccess = false;
  if (book.access_type === 'restricted' && !isOwner && !session.isAdmin) {
    if (session.profile.role === 'institution') institutionAccess = true;
    else if (['student', 'teacher'].includes(session.profile.role)) {
      const memberships = await getMyMemberships(session);
      institutionAccess = memberships.some((m) => m.status === 'active');
    }
  }
  // Paid books open for Premium members (the database checks this again for the file itself).
  let premiumAccess = false;
  if (book.access_type === 'paid' && !isOwner && !session.isAdmin) {
    premiumAccess = (await getMyPlan(session)).isPremium;
  }
  const canOpenFull =
    Boolean(book.file_path) &&
    (isOwner ||
      session.isAdmin ||
      (published &&
        (book.access_type === 'free' ||
          (book.access_type === 'restricted' && institutionAccess) ||
          (book.access_type === 'paid' && premiumAccess))));

  const fileHref = `/dashboard/library/${book.id}/file`;
  const live = session.mode === 'live';

  return (
    <>
      <p className="mb-4 text-sm">
        <Link href="/dashboard/library" className="font-medium text-brand-700 hover:underline">
          ← Back to the library
        </Link>
      </p>

      {query?.notice ? (
        <div className="mb-6">
          <Alert tone="warning">That file is not available to you right now. See the access information below.</Alert>
        </div>
      ) : null}
      {!published ? (
        <div className="mb-6">
          <Alert tone="info">
            This book is <strong>{BOOK_STATUS[book.status]?.label ?? book.status}</strong> and not yet visible in the
            library.
            {book.review_note ? ` Reviewer note: ${book.review_note}` : ''}
          </Alert>
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <BookCover book={book} coverUrl={covers[book.cover_path]} className="aspect-[3/4] w-full rounded-2xl shadow-sm" />
        </div>

        <div className="space-y-6 lg:col-span-2">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{book.title}</h1>
            <p className="mt-1 text-lg text-slate-700">by {book.author}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge>{book.grade_level}</Badge>
              <Badge tone="slate">{book.subject}</Badge>
              <Badge tone={book.access_type === 'free' ? 'green' : book.access_type === 'paid' ? 'amber' : 'blue'}>
                {accessSummary(book)}
              </Badge>
            </div>
          </div>

          {book.description ? <p className="whitespace-pre-line text-slate-800">{book.description}</p> : null}

          <Card>
            <CardTitle title="Access" />
            {book.access_type === 'free' ? (
              <p className="text-sm text-slate-700">This book is free for every signed-in learner.</p>
            ) : null}
            {book.access_type === 'restricted' ? (
              <p className="text-sm text-slate-700">
                {canOpenFull
                  ? 'You can read this book because you are connected to an institution on Zuriora.'
                  : 'This book is for members of an institution on Zuriora. Join your school with its join code on your dashboard to unlock it.'}
              </p>
            ) : null}
            {book.access_type === 'paid' ? (
              <p className="text-sm text-slate-700">
                {premiumAccess
                  ? 'This is a paid title. You can read it because you have Premium.'
                  : isOwner || session.isAdmin
                    ? 'This is a paid title. Premium members can read it.'
                    : `This is a paid title (${formatPrice(book.price_cents, book.currency)}). Premium members can read it in full, and everyone can read the free preview.`}
                {!premiumAccess && !isOwner && !session.isAdmin ? (
                  <>
                    {' '}
                    <Link href="/dashboard/pricing" className="font-medium text-brand-700 hover:underline">See Premium</Link>
                  </>
                ) : null}
              </p>
            ) : null}

            <div className="mt-4 flex flex-wrap gap-3">
              {live && canOpenFull ? (
                <a href={fileHref} target="_blank" rel="noopener noreferrer" className={buttonClasses('primary')}>
                  Read the book (opens in a new tab)
                </a>
              ) : null}
              {live && book.preview_path && (published || isOwner || session.isAdmin) ? (
                <a href={`${fileHref}?kind=preview`} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary')}>
                  Read the free preview
                </a>
              ) : null}
              {!live ? <Badge tone="amber">File downloads are turned off in demo mode</Badge> : null}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Respect the publisher&apos;s copyright: please do not copy or share this book outside Zuriora.
            </p>
          </Card>

          <Card>
            <CardTitle title="Details" />
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail label="Publisher">
                {book.publishers?.name}
                {book.publishers?.verified ? ' ✓ verified' : ''}
              </Detail>
              <Detail label="Topic">{book.topic}</Detail>
              <Detail label="Language">{book.language}</Detail>
              <Detail label="ISBN">{book.isbn}</Detail>
              <Detail label="Copyright holder">{book.copyright_holder}</Detail>
              <Detail label="Published">{formatDate(book.published_at)}</Detail>
              <Detail label="File size">
                {book.file_size ? `${(book.file_size / (1024 * 1024)).toFixed(1)} MB` : ''}
              </Detail>
            </dl>
          </Card>

          {isOwner ? (
            <LinkButton href={`/dashboard/publisher/books/${book.id}`} variant="secondary">
              Manage this book
            </LinkButton>
          ) : null}
        </div>
      </div>
    </>
  );
}
