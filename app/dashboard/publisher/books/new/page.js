import Link from 'next/link';
import ActionForm from '@/components/ActionForm';
import DemoLock from '@/components/DemoLock';
import { bookFields } from '@/components/bookFields';
import { Alert, Card, CardTitle, PageHeader } from '@/components/ui';
import { createBookAction } from '@/app/actions/books';
import { getMyPublisher } from '@/lib/data';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Add a book' };

export default async function NewBookPage() {
  const session = await requireRole('publisher');
  const publisher = await getMyPublisher(session);

  return (
    <>
      <p className="mb-4 text-sm">
        <Link href="/dashboard/publisher/books" className="font-medium text-brand-700 hover:underline">
          ← My books
        </Link>
      </p>
      <PageHeader title="Add a book" description="Start with the details. You will upload the files on the next page." />
      <div className="max-w-2xl">
        {!publisher ? (
          <Alert tone="warning">
            Create your <Link href="/dashboard/publisher" className="font-semibold underline">publisher profile</Link> first.
          </Alert>
        ) : (
          <Card>
            <CardTitle title="Book details" />
            <DemoLock what="Adding a book">
              <ActionForm action={createBookAction} fields={bookFields()} submitLabel="Save and continue" pendingLabel="Saving…" />
            </DemoLock>
          </Card>
        )}
      </div>
    </>
  );
}
