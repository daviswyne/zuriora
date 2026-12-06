'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { Alert, buttonClasses } from '@/components/ui';

function Submit({ label, pendingLabel }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClasses('primary', 'w-full sm:w-auto')}>
      {pending ? pendingLabel : label}
    </button>
  );
}

const input =
  'block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-brand-600 aria-[invalid=true]:border-red-500';

// A small form that shows the AI's answer as plain text (never as HTML).
// fields: [{ name, label, type: 'select'|'textarea'|'text'|'number', options, required, rows, maxLength, placeholder }]
export default function AiPanel({ action, fields, submitLabel, pendingLabel = 'Thinking…', showAnswer = true }) {
  const [state, formAction] = useActionState(action, {});
  const values = state?.values ?? {};
  const errors = state?.errors ?? {};
  return (
    <form action={formAction} noValidate className="space-y-4">
      {state?.error ? <Alert tone="error">{state.error}</Alert> : null}
      {fields.map((f) => {
        const id = `ai-${f.name}`;
        const common = {
          id,
          name: f.name,
          required: f.required,
          maxLength: f.maxLength,
          placeholder: f.placeholder,
          className: input,
          'aria-invalid': errors[f.name] ? 'true' : undefined,
          'aria-describedby': errors[f.name] ? `${id}-error` : undefined,
        };
        const value = values[f.name] ?? f.defaultValue ?? '';
        return (
          <div key={f.name}>
            <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-800">
              {f.label}
              {f.required ? <span aria-hidden="true" className="text-red-600"> *</span> : null}
            </label>
            {f.type === 'textarea' ? (
              <textarea {...common} rows={f.rows ?? 4} defaultValue={value} />
            ) : f.type === 'select' ? (
              <select {...common} defaultValue={value}>
                {f.placeholder ? <option value="">{f.placeholder}</option> : null}
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            ) : (
              <input {...common} type={f.type ?? 'text'} defaultValue={value} />
            )}
            {f.help ? <p className="mt-1 text-xs text-slate-600">{f.help}</p> : null}
            {errors[f.name] ? <p id={`${id}-error`} className="mt-1 text-sm font-medium text-red-700">{errors[f.name]}</p> : null}
          </div>
        );
      })}
      <Submit label={submitLabel} pendingLabel={pendingLabel} />
      {showAnswer && state?.answer ? (
        <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4" aria-live="polite">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-800">
            AI answer
          </p>
          <p className="whitespace-pre-wrap break-words text-sm text-slate-900">{state.answer}</p>
          <p className="mt-3 text-xs text-slate-600">
            AI can make mistakes. Check important facts with your teacher or textbook.
          </p>
        </div>
      ) : null}
    </form>
  );
}
