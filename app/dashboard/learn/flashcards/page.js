import Link from 'next/link';
import ActionForm from '@/components/ActionForm';
import DemoLock from '@/components/DemoLock';
import { Card, CardTitle, EmptyState, LinkButton, PageHeader } from '@/components/ui';
import { createDeckAction } from '@/app/actions/learning';
import { getMyDecks } from '@/lib/data';
import { SUBJECTS } from '@/lib/library';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Flashcards' };

export default async function FlashcardsPage() {
  const session = await requireRole('student');
  const decks = await getMyDecks(session);

  return (
    <>
      <PageHeader title="Flashcards" description="Make decks and review them with spaced repetition: cards you know come back later, cards you miss come back sooner.">
        <LinkButton href="/dashboard/learn" variant="secondary">Back to Learn</LinkButton>
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardTitle title="My decks" />
          {decks.length === 0 ? (
            <EmptyState title="No decks yet">Create your first deck on the right.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100">
              {decks.map((d) => (
                <li key={d.id}>
                  <Link href={`/dashboard/learn/flashcards/${d.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50">
                    <span className="font-medium text-slate-900">{d.title}</span>
                    <span className="text-sm text-slate-600">
                      {d.subject ? `${d.subject} · ` : ''}
                      {d.flashcards?.[0]?.count ?? 0} cards
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <CardTitle title="New deck" />
          <DemoLock what="Flashcard decks">
            <ActionForm
              action={createDeckAction}
              submitLabel="Create deck"
              pendingLabel="Creating…"
              fields={[
                { name: 'title', label: 'Deck name', required: true, maxLength: 100, placeholder: 'e.g. Biology: cell parts' },
                { name: 'subject', label: 'Subject (optional)', type: 'select', placeholder: 'No subject', options: SUBJECTS.map((s) => ({ value: s, label: s })) },
              ]}
            />
          </DemoLock>
        </Card>
      </div>
    </>
  );
}
