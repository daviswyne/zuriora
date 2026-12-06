'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { Alert, buttonClasses } from '@/components/ui';

function Button({ label, pendingLabel, variant, confirm }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className={buttonClasses(variant, 'px-3 py-1.5')}
      onClick={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
    >
      {pending ? pendingLabel : label}
    </button>
  );
}

// A single-button form wired to a server action, with its result message shown
// under the button. `hidden` carries ids such as the book being acted on.
export default function ActionButton({
  action,
  hidden = {},
  label,
  pendingLabel = 'Working…',
  variant = 'secondary',
  confirm,
}) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-2">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button label={label} pendingLabel={pendingLabel} variant={variant} confirm={confirm} />
      {state?.error ? <Alert tone="error">{state.error}</Alert> : null}
      {state?.success ? <Alert tone="success">{state.success}</Alert> : null}
    </form>
  );
}
