'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getActionSession } from '@/lib/session';
import { FILE_KINDS, isEditable, isFileKind, isOwnBookPath, workflowErrorMessage } from '@/lib/library';
import { isUuid, validateBook, validateFileAttachment } from '@/lib/validation';

const SAVE_ERROR = 'We could not save the book. Please try again.';

function bookPayload(result) {
  const d = result.data;
  return {
    title: d.title,
    author: d.author,
    description: d.description || null,
    grade_level: d.gradeLevel,
    subject: d.subject,
    topic: d.topic || null,
    language: d.language,
    isbn: d.isbn || null,
    access_type: d.accessType,
    price_cents: d.accessType === 'paid' ? result.priceCents : null,
    currency: d.currency,
    copyright_holder: d.copyrightHolder || null,
    rights_confirmed: d.rightsConfirmed,
  };
}

function readBookForm(formData) {
  return {
    title: formData.get('title'),
    author: formData.get('author'),
    description: formData.get('description'),
    gradeLevel: formData.get('gradeLevel'),
    subject: formData.get('subject'),
    topic: formData.get('topic'),
    language: formData.get('language'),
    isbn: formData.get('isbn'),
    accessType: formData.get('accessType'),
    price: formData.get('price'),
    currency: formData.get('currency'),
    copyrightHolder: formData.get('copyrightHolder'),
    rightsConfirmed: formData.get('rightsConfirmed'),
  };
}

function refresh(bookId) {
  revalidatePath('/dashboard/publisher/books');
  revalidatePath('/dashboard/library');
  if (bookId) {
    revalidatePath(`/dashboard/publisher/books/${bookId}`);
    revalidatePath(`/dashboard/library/${bookId}`);
  }
}

export async function createBookAction(_prev, formData) {
  const actor = await getActionSession(['publisher']);
  if (actor.error) return { error: actor.error };
  const { session } = actor;

  const result = validateBook(readBookForm(formData));
  if (!result.ok) return { errors: result.errors, values: result.data };

  const supabase = await createClient();
  const { data: publisher, error: publisherError } = await supabase
    .from('publishers')
    .select('id')
    .eq('owner_id', session.user.id)
    .maybeSingle();
  if (publisherError) return { error: SAVE_ERROR, values: result.data };
  if (!publisher) return { error: 'Create your publisher profile first, then add books.', values: result.data };

  const { data, error } = await supabase
    .from('books')
    .insert({ ...bookPayload(result), publisher_id: publisher.id, owner_id: session.user.id })
    .select('id')
    .single();
  if (error || !data) return { error: SAVE_ERROR, values: result.data };

  refresh(data.id);
  redirect(`/dashboard/publisher/books/${data.id}`);
}

export async function updateBookAction(_prev, formData) {
  const actor = await getActionSession(['publisher']);
  if (actor.error) return { error: actor.error };

  const bookId = formData.get('bookId');
  if (!isUuid(bookId)) return { error: 'We could not find that book.' };

  const result = validateBook(readBookForm(formData));
  if (!result.ok) return { errors: result.errors, values: result.data };

  const supabase = await createClient();
  // RLS only lets the owner update a draft or rejected book; zero rows means
  // it is locked (submitted or published) or not theirs.
  const { data, error } = await supabase.from('books').update(bookPayload(result)).eq('id', bookId).select('id');
  if (error) return { error: SAVE_ERROR, values: result.data };
  if (!data || data.length === 0) {
    return {
      error: 'This book cannot be edited while it is waiting for review or published. Withdraw it first.',
      values: result.data,
    };
  }

  refresh(bookId);
  return { success: 'Book details saved.', values: result.data };
}

// Called from the browser after it uploaded a file straight to storage. The
// server re-checks everything: the book is the caller's, the path is inside
// their own folder, and the stored object really has the expected type and size.
export async function attachBookFileAction(input) {
  const actor = await getActionSession(['publisher']);
  if (actor.error) return { error: actor.error };
  const { session } = actor;

  const check = validateFileAttachment(input);
  if (!check.ok) return { error: 'That upload could not be recognised.' };
  const { bookId, kind, path } = check.data;
  const spec = FILE_KINDS[kind];

  if (!isOwnBookPath(path, session.user.id, bookId)) return { error: 'That upload could not be recognised.' };

  const supabase = await createClient();
  const { data: book, error: bookError } = await supabase
    .from('books')
    .select('id, status, file_path, cover_path, preview_path')
    .eq('id', bookId)
    .eq('owner_id', session.user.id)
    .maybeSingle();
  if (bookError || !book) return { error: 'We could not find that book.' };
  if (!isEditable(book)) {
    return { error: 'Withdraw the book before changing its files.' };
  }

  const slash = path.lastIndexOf('/');
  const folder = path.slice(0, slash);
  const name = path.slice(slash + 1);
  const { data: listing, error: listError } = await supabase.storage.from(spec.bucket).list(folder, { search: name, limit: 5 });
  const object = listing?.find((item) => item.name === name);
  if (listError || !object) return { error: 'The upload did not finish. Please try again.' };

  const size = Number(object.metadata?.size ?? 0);
  const mime = object.metadata?.mimetype;
  if (!spec.mimeTypes.includes(mime) || size < 1 || size > spec.maxBytes) {
    await supabase.storage.from(spec.bucket).remove([path]);
    return { error: `That file is not allowed. ${spec.label} must be one of: ${spec.mimeTypes.join(', ')}, up to ${Math.round(spec.maxBytes / (1024 * 1024))} MB.` };
  }

  const update = { [spec.column]: path };
  if (kind === 'file') update.file_size = size;
  const { data: updated, error: updateError } = await supabase.from('books').update(update).eq('id', bookId).select('id');
  if (updateError || !updated || updated.length === 0) return { error: 'We could not save the upload. Please try again.' };

  // Tidy up the file this one replaced.
  const previous = book[spec.column];
  if (previous && previous !== path) await supabase.storage.from(spec.bucket).remove([previous]);

  refresh(bookId);
  return { success: `${spec.label} saved.`, path };
}

export async function removeBookFileAction(_prev, formData) {
  const actor = await getActionSession(['publisher']);
  if (actor.error) return { error: actor.error };
  const { session } = actor;

  const bookId = formData.get('bookId');
  const kind = formData.get('kind');
  if (!isUuid(bookId) || !isFileKind(kind)) return { error: 'We could not find that file.' };
  const spec = FILE_KINDS[kind];

  const supabase = await createClient();
  const { data: book } = await supabase
    .from('books')
    .select(`id, status, ${spec.column}`)
    .eq('id', bookId)
    .eq('owner_id', session.user.id)
    .maybeSingle();
  if (!book) return { error: 'We could not find that book.' };
  if (!isEditable(book)) return { error: 'Withdraw the book before changing its files.' };

  const previous = book[spec.column];
  const update = { [spec.column]: null };
  if (kind === 'file') update.file_size = null;
  const { data, error } = await supabase.from('books').update(update).eq('id', bookId).select('id');
  if (error || !data || data.length === 0) return { error: 'We could not remove that file. Please try again.' };
  if (previous) await supabase.storage.from(spec.bucket).remove([previous]);

  refresh(bookId);
  return { success: `${spec.label} removed.` };
}

async function callWorkflow(fn, bookId, doneMessage) {
  const actor = await getActionSession(['publisher']);
  if (actor.error) return { error: actor.error };
  if (!isUuid(bookId)) return { error: 'We could not find that book.' };

  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, { p_book: bookId });
  if (error) return { error: workflowErrorMessage(error) };

  refresh(bookId);
  return { success: doneMessage };
}

export async function submitBookAction(_prev, formData) {
  return callWorkflow('submit_book', formData.get('bookId'), 'Sent for review. An administrator will look at it soon.');
}

export async function withdrawBookAction(_prev, formData) {
  return callWorkflow('withdraw_book', formData.get('bookId'), 'The book is back to draft. You can edit it now.');
}

export async function deleteBookAction(_prev, formData) {
  const actor = await getActionSession(['publisher']);
  if (actor.error) return { error: actor.error };
  const { session } = actor;

  const bookId = formData.get('bookId');
  if (!isUuid(bookId)) return { error: 'We could not find that book.' };

  const supabase = await createClient();
  const { data: book } = await supabase
    .from('books')
    .select('id, status, file_path, cover_path, preview_path')
    .eq('id', bookId)
    .eq('owner_id', session.user.id)
    .maybeSingle();
  if (!book) return { error: 'We could not find that book.' };
  if (!isEditable(book)) return { error: 'Withdraw the book before deleting it.' };

  // Delete the row first; only clean up files once the book is really gone.
  const { data, error } = await supabase.from('books').delete().eq('id', bookId).select('id');
  if (error || !data || data.length === 0) return { error: 'We could not delete the book. Please try again.' };

  const byBucket = {};
  for (const spec of Object.values(FILE_KINDS)) {
    if (book[spec.column]) (byBucket[spec.bucket] ??= []).push(book[spec.column]);
  }
  for (const [bucket, paths] of Object.entries(byBucket)) {
    await supabase.storage.from(bucket).remove(paths);
  }

  refresh();
  redirect('/dashboard/publisher/books');
}
