import { Badge, Card, CardTitle } from '@/components/ui';

// Honest list of what is not built yet. Plain text on purpose: no buttons for
// features that do not exist.
const ITEMS = {
  student: [
    ['Online payment for Premium (an administrator switches Premium on for now)', 'Later'],
  ],
  teacher: [
    ['Online payment for Premium (an administrator switches Premium on for now)', 'Later'],
  ],
  institution: [
    ['Institution-only resource uploads', 'Later'],
    ['Online payment for Premium (payments stay off until authorized)', 'Later'],
  ],
  publisher: [
    ['Sales and payouts (payments stay off until authorized)', 'Later'],
  ],
};

export default function Roadmap({ role }) {
  const items = ITEMS[role] ?? [];
  return (
    <Card>
      <CardTitle title="Coming in later phases" description="These features are not built yet." />
      <ul className="divide-y divide-slate-100">
        {items.map(([label, phase]) => (
          <li key={label} className="flex items-center justify-between gap-3 py-2.5 text-sm text-slate-800">
            <span>{label}</span>
            <Badge tone="slate">{phase}</Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}
