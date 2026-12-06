'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, buttonClasses } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
import { FILE_KINDS, buildStoragePath } from '@/lib/library';
import { attachBookFileAction, removeBookFileAction } from '@/app/actions/books';

async function looksLikePdf(file) {
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  return String.fromCharCode(...head) === '%PDF-';
}

function megabytes(bytes) {
  return Math.round(bytes / (1024 * 1024));
}

// Uploads one file straight to private storage with the person's own session
// (the storage policies allow writes only inside their own folder), then asks
// the server to verify and attach it. The checks here are a convenience; the
// server and database repeat them.
export default function BookUploader({ bookId, userId, kind, hasFile, locked }) {
  const spec = FILE_KINDS[kind];
  const router = useRouter();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  async function onChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setMessage(null);

    if (!spec.mimeTypes.includes(file.type)) {
      setMessage({ tone: 'error', text: `Choose a ${spec.label.toLowerCase()}.` });
      return;
    }
    if (file.size > spec.maxBytes) {
      setMessage({ tone: 'error', text: `That file is ${megabytes(file.size)} MB. The limit is ${megabytes(spec.maxBytes)} MB.` });
      return;
    }
    if (file.type === 'application/pdf' && !(await looksLikePdf(file))) {
      setMessage({ tone: 'error', text: 'That file does not look like a real PDF.' });
      return;
    }

    setBusy(true);
    try {
      const path = buildStoragePath(userId, bookId, kind, file.type, crypto.randomUUID());
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from(spec.bucket)
        .upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) {
        setMessage({ tone: 'error', text: 'The upload failed. Check your connection and try again.' });
        return;
      }
      const result = await attachBookFileAction({ bookId, kind, path });
      if (result?.error) {
        setMessage({ tone: 'error', text: result.error });
        return;
      }
      setMessage({ tone: 'success', text: result.success });
      router.refresh();
    } catch {
      setMessage({ tone: 'error', text: 'Something went wrong. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  async function onRemove() {
    if (!window.confirm(`Remove the ${spec.label.toLowerCase()}?`)) return;
    setBusy(true);
    const formData = new FormData();
    formData.set('bookId', bookId);
    formData.set('kind', kind);
    const result = await removeBookFileAction({}, formData);
    setBusy(false);
    setMessage(result?.error ? { tone: 'error', text: result.error } : { tone: 'success', text: result.success });
    router.refresh();
  }

  const inputId = `upload-${kind}`;
  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium text-slate-900">{spec.label}</p>
          <p className="text-sm text-slate-600">
            {hasFile ? 'Uploaded.' : 'Not uploaded yet.'} Up to {megabytes(spec.maxBytes)} MB.
          </p>
        </div>
        {locked ? null : (
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              accept={spec.mimeTypes.join(',')}
              onChange={onChange}
              disabled={busy}
              className="sr-only"
            />
            <label htmlFor={inputId} className={buttonClasses('secondary', `px-3 py-1.5 cursor-pointer ${busy ? 'opacity-60' : ''}`)}>
              {busy ? 'Working…' : hasFile ? 'Replace' : 'Choose file'}
            </label>
            {hasFile && kind !== 'file' ? (
              <button type="button" onClick={onRemove} disabled={busy} className={buttonClasses('danger', 'px-3 py-1.5')}>
                Remove
              </button>
            ) : null}
          </div>
        )}
      </div>
      {message ? (
        <div className="mt-3">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      ) : null}
    </div>
  );
}
