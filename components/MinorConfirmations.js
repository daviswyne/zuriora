import ActionForm from '@/components/ActionForm';
import { Card, CardTitle } from '@/components/ui';
import { confirmMinorAction } from '@/app/actions/trust';

// Under-18 students who said so at sign-up. They cannot send private messages until
// a teacher of theirs or their school confirms them here.
export default function MinorConfirmations({ minors }) {
  if (!minors || minors.length === 0) return null;
  return (
    <Card>
      <CardTitle
        title="Students under 18 waiting for you"
        description="Confirm only students you know are in your class or school. Once confirmed, they can use private messages with their teachers."
      />
      <ul className="divide-y divide-slate-100">
        {minors.map((m) => (
          <li key={m.student_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="font-medium text-slate-900">{m.full_name}</span>
            <ActionForm action={confirmMinorAction} hidden={{ studentId: m.student_id }} submitLabel="Confirm" pendingLabel="Saving…" fields={[]} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
