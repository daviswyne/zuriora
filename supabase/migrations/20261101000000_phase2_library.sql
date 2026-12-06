-- ============================================================================
-- Zuriora Phase 2: digital textbook library
-- Adds: books, private storage buckets, publisher -> administrator approval.
--
-- Run AFTER 20261022000000_phase1_core.sql.
--
-- Security model
--   * A book moves draft -> submitted -> approved | rejected. Clients can never
--     write the status column; only submit_book(), withdraw_book() and
--     review_book() change it, and review_book() is administrator-only.
--   * Any signed-in user can see approved books (the catalogue). Publishers see
--     their own books in any state. Administrators see everything.
--   * Book FILES live in private storage buckets. Who may read a file is decided
--     by can_read_book_file() / can_read_book_asset() inside the database, so the
--     app cannot grant access by mistake.
--       free        -> any signed-in user may read the file
--       restricted  -> only active institution members (and institution owners)
--                      may read the file
--       paid        -> only the publisher and administrators for now; paid
--                      access arrives with payments (not activated yet)
--   * Publishers can only write files under a folder named after their own
--     user id, and a book's file paths must live under that folder, so one
--     publisher can never point a book at another publisher's file.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Types
-- ----------------------------------------------------------------------------
create type public.book_status as enum ('draft', 'submitted', 'approved', 'rejected');
create type public.book_access as enum ('free', 'restricted', 'paid');

-- ----------------------------------------------------------------------------
-- books
-- ----------------------------------------------------------------------------
create table public.books (
  id               uuid primary key default gen_random_uuid(),
  publisher_id     uuid not null references public.publishers (id) on delete cascade,
  owner_id         uuid not null references public.profiles (id) on delete cascade,
  title            text not null check (char_length(title) between 2 and 200),
  author           text not null check (char_length(author) between 2 and 150),
  description      text check (description is null or char_length(description) <= 2000),
  grade_level      text not null check (char_length(grade_level) between 1 and 40),
  subject          text not null check (char_length(subject) between 1 and 60),
  topic            text check (topic is null or char_length(topic) <= 100),
  language         text not null default 'English' check (char_length(language) between 1 and 40),
  isbn             text check (isbn is null or isbn ~ '^[0-9Xx-]{10,17}$'),
  access_type      public.book_access not null default 'free',
  price_cents      integer check (price_cents is null or price_cents between 1 and 100000000),
  currency         text not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  copyright_holder text check (copyright_holder is null or char_length(copyright_holder) <= 150),
  rights_confirmed boolean not null default false,
  cover_path       text check (cover_path is null or char_length(cover_path) <= 300),
  preview_path     text check (preview_path is null or char_length(preview_path) <= 300),
  file_path        text check (file_path is null or char_length(file_path) <= 300),
  file_size        bigint check (file_size is null or file_size between 1 and 52428800),
  status           public.book_status not null default 'draft',
  review_note      text check (review_note is null or char_length(review_note) <= 1000),
  submitted_at     timestamptz,
  reviewed_at      timestamptz,
  reviewed_by      uuid references public.profiles (id) on delete set null,
  published_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  -- only paid books carry a price, and paid books must have one
  constraint books_price_matches_access check (
    (access_type = 'paid' and price_cents is not null)
    or (access_type <> 'paid' and price_cents is null)
  ),
  -- every stored path must sit inside the owner's own folder
  constraint books_file_path_in_owner_folder    check (file_path    is null or file_path    like owner_id::text || '/%'),
  constraint books_cover_path_in_owner_folder   check (cover_path   is null or cover_path   like owner_id::text || '/%'),
  constraint books_preview_path_in_owner_folder check (preview_path is null or preview_path like owner_id::text || '/%')
);

create index books_status_idx       on public.books (status);
create index books_publisher_id_idx on public.books (publisher_id);
create index books_owner_id_idx     on public.books (owner_id);
create index books_catalogue_idx    on public.books (grade_level, subject) where status = 'approved';

create trigger books_set_updated_at
  before update on public.books
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER so policies cannot recurse)
-- ----------------------------------------------------------------------------
create or replace function public.owns_publisher(p_publisher uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.publishers
    where id = p_publisher and owner_id = auth.uid()
  );
$$;

-- Does the publisher have at least one approved book? (lets readers see the
-- publisher's name next to a book even before the publisher is "verified")
create or replace function public.publisher_is_listed(p_publisher uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.books
    where publisher_id = p_publisher and status = 'approved'
  );
$$;

create or replace function public.has_institution_access()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships
    where user_id = auth.uid() and status = 'active'
  ) or exists (
    select 1 from public.institutions
    where owner_id = auth.uid()
  );
$$;

-- May the caller read this FULL book file?
create or replace function public.can_read_book_file(p_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1 from public.books b
    where b.file_path = p_path
      and (
        b.owner_id = auth.uid()
        or public.is_admin()
        or (
          b.status = 'approved'
          and (
            b.access_type = 'free'
            or (b.access_type = 'restricted' and public.has_institution_access())
          )
        )
      )
  );
$$;

-- May the caller read this cover image or free preview?
create or replace function public.can_read_book_asset(p_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1 from public.books b
    where (b.cover_path = p_path or b.preview_path = p_path)
      and (b.owner_id = auth.uid() or public.is_admin() or b.status = 'approved')
  );
$$;

-- ----------------------------------------------------------------------------
-- Approval workflow functions
-- ----------------------------------------------------------------------------
-- Publisher: send a book for review.
create or replace function public.submit_book(p_book uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.books%rowtype;
begin
  select * into b from public.books where id = p_book;
  if not found or b.owner_id is distinct from auth.uid() then
    raise exception 'NOT_FOUND';
  end if;
  if b.status not in ('draft', 'rejected') then
    raise exception 'WRONG_STATUS';
  end if;
  if b.file_path is null then
    raise exception 'MISSING_FILE';
  end if;
  if not b.rights_confirmed or b.copyright_holder is null or char_length(trim(b.copyright_holder)) = 0 then
    raise exception 'RIGHTS_NOT_CONFIRMED';
  end if;

  update public.books
     set status = 'submitted', submitted_at = now(), review_note = null,
         reviewed_at = null, reviewed_by = null
   where id = p_book;
end;
$$;

-- Publisher: take a submitted or published book back to draft so it can be edited.
create or replace function public.withdraw_book(p_book uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.books%rowtype;
begin
  select * into b from public.books where id = p_book;
  if not found or b.owner_id is distinct from auth.uid() then
    raise exception 'NOT_FOUND';
  end if;
  if b.status not in ('submitted', 'approved') then
    raise exception 'WRONG_STATUS';
  end if;

  update public.books
     set status = 'draft', published_at = null, submitted_at = null
   where id = p_book;
end;
$$;

-- Administrator: approve (publish) or reject a submitted book.
create or replace function public.review_book(p_book uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.books%rowtype;
  note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'NOT_ADMIN';
  end if;

  select * into b from public.books where id = p_book;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if b.owner_id = auth.uid() then
    raise exception 'OWN_BOOK';
  end if;
  if b.status <> 'submitted' then
    raise exception 'WRONG_STATUS';
  end if;
  if not p_approve and note is null then
    raise exception 'NOTE_REQUIRED';
  end if;
  if note is not null and char_length(note) > 1000 then
    raise exception 'NOTE_TOO_LONG';
  end if;

  if p_approve then
    update public.books
       set status = 'approved', review_note = null, reviewed_at = now(),
           reviewed_by = auth.uid(), published_at = now()
     where id = p_book;
  else
    update public.books
       set status = 'rejected', review_note = note, reviewed_at = now(),
           reviewed_by = auth.uid(), published_at = null
     where id = p_book;
  end if;
end;
$$;

-- Administrator: mark a publisher as verified (or remove verification).
create or replace function public.set_publisher_verified(p_publisher uuid, p_verified boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'NOT_ADMIN';
  end if;
  update public.publishers set verified = p_verified where id = p_publisher;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
end;
$$;

revoke all on function public.owns_publisher(uuid)            from public, anon;
revoke all on function public.publisher_is_listed(uuid)       from public, anon;
revoke all on function public.has_institution_access()         from public, anon;
revoke all on function public.can_read_book_file(text)        from public, anon;
revoke all on function public.can_read_book_asset(text)       from public, anon;
revoke all on function public.submit_book(uuid)               from public, anon;
revoke all on function public.withdraw_book(uuid)             from public, anon;
revoke all on function public.review_book(uuid, boolean, text) from public, anon;
revoke all on function public.set_publisher_verified(uuid, boolean) from public, anon;

grant execute on function public.owns_publisher(uuid)            to authenticated;
grant execute on function public.publisher_is_listed(uuid)       to authenticated;
grant execute on function public.has_institution_access()         to authenticated;
grant execute on function public.can_read_book_file(text)        to authenticated;
grant execute on function public.can_read_book_asset(text)       to authenticated;
grant execute on function public.submit_book(uuid)               to authenticated;
grant execute on function public.withdraw_book(uuid)             to authenticated;
grant execute on function public.review_book(uuid, boolean, text) to authenticated;
grant execute on function public.set_publisher_verified(uuid, boolean) to authenticated;

-- ----------------------------------------------------------------------------
-- Row Level Security: books
-- ----------------------------------------------------------------------------
alter table public.books enable row level security;

create policy books_select on public.books
  for select to authenticated
  using (status = 'approved' or owner_id = auth.uid() or public.is_admin());

create policy books_insert_owner on public.books
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and public.current_user_role() = 'publisher'
    and public.owns_publisher(publisher_id)
  );

-- Owners can edit only while the book is a draft or was rejected. Approved and
-- submitted books are frozen until withdrawn, so published content cannot change
-- without a new review.
create policy books_update_owner on public.books
  for update to authenticated
  using (owner_id = auth.uid() and status in ('draft', 'rejected'))
  with check (owner_id = auth.uid() and status in ('draft', 'rejected'));

create policy books_delete_owner on public.books
  for delete to authenticated
  using (owner_id = auth.uid() and status in ('draft', 'rejected'));

-- Extra policies on publishers: administrators see all, readers see the
-- publisher behind any approved book.
create policy publishers_select_admin on public.publishers
  for select to authenticated
  using (public.is_admin());

create policy publishers_select_listed on public.publishers
  for select to authenticated
  using (public.publisher_is_listed(id));

-- ----------------------------------------------------------------------------
-- Column-level privileges
-- status, review_note, reviewed_*, submitted_at and published_at are written
-- only by the SECURITY DEFINER functions above. reviewed_by is never readable.
-- ----------------------------------------------------------------------------
revoke all on public.books from anon, authenticated;

grant select (
  id, publisher_id, owner_id, title, author, description, grade_level, subject, topic,
  language, isbn, access_type, price_cents, currency, copyright_holder, rights_confirmed,
  cover_path, preview_path, file_path, file_size, status, review_note,
  submitted_at, reviewed_at, published_at, created_at, updated_at
) on public.books to authenticated;

grant insert (
  publisher_id, owner_id, title, author, description, grade_level, subject, topic,
  language, isbn, access_type, price_cents, currency, copyright_holder, rights_confirmed
) on public.books to authenticated;

grant update (
  title, author, description, grade_level, subject, topic, language, isbn,
  access_type, price_cents, currency, copyright_holder, rights_confirmed,
  cover_path, preview_path, file_path, file_size
) on public.books to authenticated;

grant delete on public.books to authenticated;

-- ----------------------------------------------------------------------------
-- Storage: two PRIVATE buckets (nothing is publicly downloadable)
--   book-files  : the full book (PDF)
--   book-assets : cover images and free preview PDFs
-- Supabase's free plan allows files up to 50 MB.
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('book-files',  'book-files',  false, 52428800, array['application/pdf']),
  ('book-assets', 'book-assets', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Publishers write only inside a folder named after their own user id.
create policy zuriora_books_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('book-files', 'book-assets')
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.current_user_role() = 'publisher'
  );

create policy zuriora_books_storage_update on storage.objects
  for update to authenticated
  using (
    bucket_id in ('book-files', 'book-assets')
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.current_user_role() = 'publisher'
  )
  with check (
    bucket_id in ('book-files', 'book-assets')
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.current_user_role() = 'publisher'
  );

create policy zuriora_books_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('book-files', 'book-assets')
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.current_user_role() = 'publisher'
  );

-- Reading: your own folder, or whatever the access functions allow.
create policy zuriora_book_files_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'book-files'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.can_read_book_file(name))
  );

create policy zuriora_book_assets_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'book-assets'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.can_read_book_asset(name))
  );
