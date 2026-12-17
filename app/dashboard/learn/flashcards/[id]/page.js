import { notFound } from 'next/navigation';
import ActionButton from '@/components/ActionButton';
import ActionForm from '@/components/ActionForm';
import FlashcardStudy from '@/components/FlashcardStudy';
import { Badge, Card, CardTitle, EmptyState, LinkButton, PageHeader } from '@/components/ui';
import { addCardsAction, deleteCardAction, deleteDeckAction } from '@/app/actions/learning';
import { getDeck } from '@/lib/data';
import { boxLabel } from '@/lib/learning';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Flashcard deck' };

export default async function DeckPage({ params }) {
  const session = await requireRole('student');
  const { id } = await params;
  const deck = await getDeck(session, id);
  if (!deck || deck.owner_id !== session.user.id) notFound();
  const due = deck.cards.filter((c) => c.due);

  return (
    <>
      <PageHeader title={deck.title} description={`${deck.cards.length} cards · ${due.length} due now`}>
        <LinkButton href="/dashboard/learn/flashcards" variant="secondary">All decks</LinkButton>
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardTitle title="Study" description="Cards that are due now." />
            <FlashcardStudy deckId={deck.id} cards={due.map((c) => ({ id: c.id, front: c.front, back: c.back }))} />
          </Card>
          <Card>
            <CardTitle title="Cards" />
            {deck.cards.length === 0 ? (
              <EmptyState title="This deck is empty">Add cards on the right.</EmptyState>
            ) : (
              <ul className="divide-y divide-slate-100">
                {deck.cards.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium text-slate-900">{c.front}</p>
                      <p className="text-sm text-slate-600">{c.back}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={c.box >= 5 ? 'green' : 'slate'}>{boxLabel(c.box)}</Badge>
                      <ActionButton action={deleteCardAction} hidden={{ cardId: c.id, deckId: deck.id }} label="Delete" variant="danger" confirm="Delete this card?" />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardTitle title="Add cards" description="One card per line, written as: front | back" />
            <ActionForm
              action={addCardsAction}
              hidden={{ deckId: deck.id }}
              submitLabel="Add cards"
              pendingLabel="Adding…"
              fields={[{ name: 'cards', label: 'Cards', type: 'textarea', rows: 6, required: true, placeholder: 'Powerhouse of the cell | Mitochondria' }]}
            />
          </Card>
          <Card>
            <CardTitle title="Delete this deck" />
            <ActionButton action={deleteDeckAction} hidden={{ deckId: deck.id }} label="Delete deck" variant="danger" confirm="Delete this deck and all its cards?" />
          </Card>
        </div>
      </div>
    </>
  );
}
