'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { Alert, buttonClasses } from '@/components/ui';

function SubmitButton({ label, pendingLabel }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-disabled={pending} className={buttonClasses('primary', 'w-full sm:w-auto')}>
      {pending ? pendingLabel : label}
    </button>
  );
}

const inputClasses =
  'block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-brand-600 aria-[invalid=true]:border-red-500';

// A reusable form driven by a plain field list, wired to a server action.
//
//   fields: [{ name, label, type, required, options, defaultValue, help,
//              autoComplete, maxLength, rows, placeholder }]
//   type: text | email | password | textarea | select | checkbox
//
// The action receives (previousState, formData) and returns
//   { error?, success?, errors?: { field: message }, values?: { field: value } }
// `values` is shown again after a failed submit so people do not retype everything.
export default function ActionForm({
  action,
  fields,
  submitLabel,
  pendingLabel = 'Saving…',
  hidden = {},
  children = null,
}) {
  const [state, formAction] = useActionState(action, {});
  const errors = state?.errors ?? {};
  const values = state?.values ?? {};

  return (
    <form action={formAction} noValidate className="space-y-4">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}

      {state?.error ? <Alert tone="error">{state.error}</Alert> : null}
      {state?.success ? <Alert tone="success">{state.success}</Alert> : null}

      {fields.map((field) => {
        const id = `field-${field.name}`;
        const error = errors[field.name];
        const describedBy = [error ? `${id}-error` : null, field.help ? `${id}-help` : null]
          .filter(Boolean)
          .join(' ');
        const value = values[field.name] ?? field.defaultValue ?? '';
        const common = {
          id,
          name: field.name,
          required: field.required,
          maxLength: field.maxLength,
          placeholder: field.placeholder,
          autoComplete: field.autoComplete,
          'aria-invalid': error ? 'true' : undefined,
          'aria-describedby': describedBy || undefined,
          className: inputClasses,
        };

        if (field.type === 'checkbox') {
          return (
            <div key={field.name}>
              <label htmlFor={id} className="flex items-start gap-3 text-sm text-slate-800">
                <input
                  id={id}
                  name={field.name}
                  type="checkbox"
                  defaultChecked={Boolean(values[field.name] ?? field.defaultValue)}
                  aria-invalid={error ? 'true' : undefined}
                  aria-describedby={describedBy || undefined}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                <span>{field.label}</span>
              </label>
              {field.help ? (
                <p id={`${id}-help`} className="mt-1 pl-7 text-xs text-slate-600">
                  {field.help}
                </p>
              ) : null}
              {error ? (
                <p id={`${id}-error`} className="mt-1 pl-7 text-sm font-medium text-red-700">
                  {error}
                </p>
              ) : null}
            </div>
          );
        }

        return (
          <div key={field.name}>
            <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-800">
              {field.label}
              {field.required ? <span aria-hidden="true" className="text-red-600"> *</span> : null}
            </label>

            {field.type === 'textarea' ? (
              <textarea {...common} rows={field.rows ?? 4} defaultValue={value} />
            ) : field.type === 'select' ? (
              <select {...common} defaultValue={value}>
                {field.placeholder ? <option value="">{field.placeholder}</option> : null}
                {field.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <input {...common} type={field.type ?? 'text'} defaultValue={field.type === 'password' ? undefined : value} />
            )}

            {field.help ? (
              <p id={`${id}-help`} className="mt-1 text-xs text-slate-600">
                {field.help}
              </p>
            ) : null}
            {error ? (
              <p id={`${id}-error`} className="mt-1 text-sm font-medium text-red-700">
                {error}
              </p>
            ) : null}
          </div>
        );
      })}

      {children}
      <SubmitButton label={submitLabel} pendingLabel={pendingLabel} />
    </form>
  );
}
