'use client';

import { useState, useTransition } from 'react';
import { reviewCardAction } from '@/app/actions/learning';
import { Alert, buttonClasses } from '@/components/ui';

// Shows the cards that are due, one at a time. Marking a card saves it to the
// spaced-repetition schedule (Leitner boxes) in the database.
export default function FlashcardStudy({ deckId, cards }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState(0);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  if (cards.length === 0) return <Alert tone="success">Nothing is due right now. Come back later.</Alert>;
  if (index >= cards.length) {
    return (
      <Alert tone="success">
        Session finished. You knew {known} of {cards.length} cards. Cards you missed come back sooner.
      </Alert>
    );
  }
  const card = cards[index];

  function mark(wasKnown) {
    const data = new FormData();
    data.set('cardId', card.id);
    data.set('deckId', deckId);
    data.set('known', wasKnown ? 'yes' : 'no');
    startTransition(async () => {
      const result = await reviewCardAction({}, data);
      if (result?.error) return setError(result.error);
      setError('');
      if (wasKnown) setKnown((k) => k + 1);
      setFlipped(false);
      setIndex((i) => i + 1);
    });
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600" aria-live="polite">
        Card {index + 1} of {cards.length}
      </p>
      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-label={flipped ? 'Show the front of the card' : 'Show the back of the card'}
        className="flex min-h-[10rem] w-full items-center justify-center rounded-2xl border border-slate-300 bg-white p-6 text-center text-lg font-medium text-slate-900 shadow-sm hover:bg-slate-50"
      >
        {flipped ? card.back : card.front}
      </button>
      {error ? <Alert tone="error">{error}</Alert> : null}
      {flipped ? (
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={pending} onClick={() => mark(true)} className={buttonClasses('primary')}>
            I knew it
          </button>
          <button type="button" disabled={pending} onClick={() => mark(false)} className={buttonClasses('secondary')}>
            Not yet
          </button>
        </div>
      ) : (
        <p className="text-sm text-slate-600">Tap the card to see the answer.</p>
      )}
    </div>
  );
}
