import { Card } from '@/components/ui';
import { getCommunitySettings } from '@/lib/data';
import { ENCOURAGEMENTS, VERSES, VERSE_NOTE, pickDaily } from '@/lib/community';

// A short daily message. The Bible verse is OPTIONAL and appears only for people who turned it on.
export default async function DailyEncouragement({ session }) {
  const settings = await getCommunitySettings(session);
  if (!settings.encouragement && !settings.daily_verse) return null;
  const message = pickDaily(ENCOURAGEMENTS, new Date(), session.user.id);
  const verse = pickDaily(VERSES, new Date(), session.user.id);
  return (
    <Card className="mb-6 bg-brand-50/50">
      {settings.encouragement ? <p className="text-slate-800">{message}</p> : null}
      {settings.daily_verse ? (
        <figure className={settings.encouragement ? 'mt-3 border-t border-brand-100 pt-3' : ''}>
          <blockquote className="text-sm italic text-slate-800">“{verse.text}”</blockquote>
          <figcaption className="mt-1 text-sm font-medium text-slate-700">{verse.ref} (KJV)</figcaption>
          <p className="mt-1 text-xs text-slate-600">{VERSE_NOTE}</p>
        </figure>
      ) : null}
    </Card>
  );
}
