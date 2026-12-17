-- ============================================================================
-- Zuriora Phase 2: library database security tests
--
-- Runs AFTER phase1_rls.sql in the same scratch database (run.sh does this), so
-- the Phase 1 users, helper functions in schema t, and publishers already exist.
-- Emulates the parts of Supabase Storage the migration relies on, applies the
-- Phase 2 migration, then tries to break it as different users.
-- ============================================================================
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
set client_min_messages = notice;

-- ---------------------------------------------------------------- storage stub
create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner uuid,
  metadata jsonb
);
alter table storage.objects enable row level security;
-- same behaviour as Supabase: every path segment except the file name
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:coalesce(array_length(string_to_array(name, '/'), 1), 1) - 1]
$$;
grant usage on schema storage to anon, authenticated;
grant select, insert, update, delete on storage.objects to authenticated;
grant select on storage.buckets to authenticated;

-- ---------------------------------------------------------------- migration
\ir ../../supabase/migrations/20261101000000_phase2_library.sql

-- ---------------------------------------------------------------- helpers
create table t.ids (name text primary key, id uuid not null);
create function t.id(n text) returns uuid language sql stable as $$ select id from t.ids where name = n $$;

create function t.run(uid uuid, stmt text) returns void language plpgsql as $$
begin
  perform t.as_user(uid);
  execute stmt;
  reset role;
end $$;

-- Creates a draft book as a publisher and remembers its id under `n`.
create function t.new_book(uid uuid, n text, access text, price int, title text) returns void language plpgsql as $$
declare new_id uuid; pub uuid;
begin
  select id into pub from public.publishers where owner_id = uid;
  perform t.as_user(uid);
  insert into public.books (publisher_id, owner_id, title, author, grade_level, subject, access_type, price_cents)
  values (pub, uid, title, 'Test Author', 'Grade 9', 'Mathematics', access::public.book_access, price)
  returning id into new_id;
  reset role;
  insert into t.ids values (n, new_id);
end $$;

-- Gives a draft its file + rights, submits it, and has the administrator decide.
create function t.publish(uid uuid, n text, admin uuid) returns void language plpgsql as $$
begin
  perform t.run(uid, format(
    'update public.books set file_path = %L, file_size = 5000, cover_path = %L, preview_path = %L, copyright_holder = %L, rights_confirmed = true where id = %L',
    uid || '/' || n || '/full.pdf', uid || '/' || n || '/cover.png', uid || '/' || n || '/preview.pdf', 'Test Publisher', t.id(n)));
  perform t.run(uid, format('select public.submit_book(%L)', t.id(n)));
  perform t.run(admin, format('select public.review_book(%L, true)', t.id(n)));
end $$;

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-00000000000c', 'root@test', '{"full_name":"Root Admin","role":"student"}');
update public.profiles set is_admin = true where id = 'a0000000-0000-0000-0000-00000000000c';

\set alice   '''a0000000-0000-0000-0000-000000000001'''
\set bob     '''a0000000-0000-0000-0000-000000000002'''
\set carol   '''a0000000-0000-0000-0000-000000000003'''
\set dave    '''a0000000-0000-0000-0000-000000000004'''
\set frank   '''a0000000-0000-0000-0000-000000000006'''
\set ivy     '''a0000000-0000-0000-0000-000000000009'''
\set admin   '''a0000000-0000-0000-0000-00000000000c'''

insert into public.institutions (owner_id, name, type) values (:dave, 'Phase2 School', 'school')
  on conflict (owner_id) do nothing;
select id as dave_inst from public.institutions where owner_id = :dave \gset
delete from public.memberships where user_id in (:alice, :bob);

-- ================================================================ 1. creating books
select t.new_book(:frank, 'b_free', 'free', null, 'Free Maths');
select t.check('a publisher can create a book; it starts as a draft',
  (select status from public.books where id = t.id('b_free')) = 'draft');

select t.expect_error('a student cannot create a book', :alice,
  format('insert into public.books (publisher_id, owner_id, title, author, grade_level, subject) values (%L, %L, ''Nope'', ''Nobody'', ''G1'', ''Art'')',
    (select id from public.publishers where owner_id = :frank), :alice), 'row-level security');
select t.expect_error('a publisher cannot create a book under another publisher', :frank,
  format('insert into public.books (publisher_id, owner_id, title, author, grade_level, subject) values (%L, %L, ''Steal'', ''Me'', ''G1'', ''Art'')',
    (select id from public.publishers where owner_id = :ivy), :frank), 'row-level security');
select t.expect_error('a publisher cannot create a book owned by someone else', :frank,
  format('insert into public.books (publisher_id, owner_id, title, author, grade_level, subject) values (%L, %L, ''Fake'', ''Me'', ''G1'', ''Art'')',
    (select id from public.publishers where owner_id = :frank), :ivy), 'row-level security');
select t.expect_error('a publisher cannot create a book that is already approved', :frank,
  format('insert into public.books (publisher_id, owner_id, title, author, grade_level, subject, status) values (%L, %L, ''Sneaky'', ''Me'', ''G1'', ''Art'', ''approved'')',
    (select id from public.publishers where owner_id = :frank), :frank), 'permission denied');
select t.expect_error('a paid book must have a price', :frank,
  format('insert into public.books (publisher_id, owner_id, title, author, grade_level, subject, access_type) values (%L, %L, ''Paid'', ''Me'', ''G1'', ''Art'', ''paid'')',
    (select id from public.publishers where owner_id = :frank), :frank), 'books_price_matches_access');
select t.expect_error('a free book cannot carry a price', :frank,
  format('insert into public.books (publisher_id, owner_id, title, author, grade_level, subject, access_type, price_cents) values (%L, %L, ''Free'', ''Me'', ''G1'', ''Art'', ''free'', 500)',
    (select id from public.publishers where owner_id = :frank), :frank), 'books_price_matches_access');
select t.expect_error('invalid ISBN text is rejected', :frank,
  format('insert into public.books (publisher_id, owner_id, title, author, grade_level, subject, isbn) values (%L, %L, ''Isbn'', ''Me'', ''G1'', ''Art'', ''not an isbn!'')',
    (select id from public.publishers where owner_id = :frank), :frank), 'violates check constraint');

-- ================================================================ 2. draft privacy and column protection
select t.check('a draft is visible to its publisher and the administrator only',
  t.scalar(:frank, 'select count(*) from public.books') = 1
  and t.scalar(:admin, 'select count(*) from public.books') = 1
  and t.scalar(:alice, 'select count(*) from public.books') = 0
  and t.scalar(:ivy, 'select count(*) from public.books') = 0);

select t.expect_error('a publisher cannot approve their own book by editing status', :frank,
  format('update public.books set status = ''approved'' where id = %L', t.id('b_free')), 'permission denied');
select t.expect_error('a publisher cannot write the review note', :frank,
  format('update public.books set review_note = ''great'' where id = %L', t.id('b_free')), 'permission denied');
select t.expect_error('a publisher cannot set published_at', :frank,
  format('update public.books set published_at = now() where id = %L', t.id('b_free')), 'permission denied');
select t.expect_error('a publisher cannot move a book to another publisher', :frank,
  format('update public.books set publisher_id = %L where id = %L', (select id from public.publishers where owner_id = :ivy), t.id('b_free')), 'permission denied');
select t.expect_error('reviewed_by is never readable by clients', :alice,
  'select reviewed_by from public.books', 'permission denied');
select t.check('another publisher cannot edit the book',
  t.affected(:ivy, format('update public.books set title = ''Hijacked'' where id = %L', t.id('b_free'))) = 0);
select t.expect_error('a book file path must be inside the owner''s own folder', :frank,
  format('update public.books set file_path = %L where id = %L', 'a0000000-0000-0000-0000-000000000009/stolen.pdf', t.id('b_free')),
  'books_file_path_in_owner_folder');
select t.expect_error('a cover path must be inside the owner''s own folder', :frank,
  format('update public.books set cover_path = %L where id = %L', 'a0000000-0000-0000-0000-000000000009/stolen.png', t.id('b_free')),
  'books_cover_path_in_owner_folder');

-- ================================================================ 3. submitting
select t.expect_error('a book cannot be submitted without a file', :frank,
  format('select public.submit_book(%L)', t.id('b_free')), 'MISSING_FILE');
select t.check('the publisher can attach a file to a draft',
  t.affected(:frank, format('update public.books set file_path = %L, file_size = 5000, cover_path = %L, preview_path = %L where id = %L',
    'a0000000-0000-0000-0000-000000000006/b_free/full.pdf', 'a0000000-0000-0000-0000-000000000006/b_free/cover.png',
    'a0000000-0000-0000-0000-000000000006/b_free/preview.pdf', t.id('b_free'))) = 1);
select t.expect_error('a book cannot be submitted until the publisher confirms the rights', :frank,
  format('select public.submit_book(%L)', t.id('b_free')), 'RIGHTS_NOT_CONFIRMED');
select t.check('the publisher confirms copyright',
  t.affected(:frank, format('update public.books set copyright_holder = ''Frank Press'', rights_confirmed = true where id = %L', t.id('b_free'))) = 1);
select t.expect_error('another publisher cannot submit someone else''s book', :ivy,
  format('select public.submit_book(%L)', t.id('b_free')), 'NOT_FOUND');
select t.expect_error('a student cannot submit a book', :alice,
  format('select public.submit_book(%L)', t.id('b_free')), 'NOT_FOUND');
select t.run(:frank, format('select public.submit_book(%L)', t.id('b_free')));
select t.check('submit_book moves a complete draft to submitted',
  (select status from public.books where id = t.id('b_free')) = 'submitted'
  and (select submitted_at from public.books where id = t.id('b_free')) is not null);
select t.expect_error('a submitted book cannot be submitted twice', :frank,
  format('select public.submit_book(%L)', t.id('b_free')), 'WRONG_STATUS');
select t.check('a submitted book is frozen: the publisher cannot edit or delete it',
  t.affected(:frank, format('update public.books set title = ''Changed'' where id = %L', t.id('b_free'))) = 0
  and t.affected(:frank, format('delete from public.books where id = %L', t.id('b_free'))) = 0);
select t.check('a submitted book is still hidden from readers',
  t.scalar(:alice, 'select count(*) from public.books') = 0);

-- ================================================================ 4. administrator review
select t.expect_error('a student cannot review books', :alice,
  format('select public.review_book(%L, true)', t.id('b_free')), 'NOT_ADMIN');
select t.expect_error('a publisher cannot approve their own book', :frank,
  format('select public.review_book(%L, true)', t.id('b_free')), 'NOT_ADMIN');
select t.expect_error('rejecting needs a note', :admin,
  format('select public.review_book(%L, false)', t.id('b_free')), 'NOTE_REQUIRED');
select t.expect_error('a blank rejection note is not enough', :admin,
  format('select public.review_book(%L, false, ''   '')', t.id('b_free')), 'NOTE_REQUIRED');
select t.run(:admin, format('select public.review_book(%L, false, ''Please upload a clearer scan.'')', t.id('b_free')));
select t.check('a rejected book shows the note to its publisher only',
  (select status from public.books where id = t.id('b_free')) = 'rejected'
  and t.scalar(:frank, format('select count(*) from public.books where review_note = %L', 'Please upload a clearer scan.')) = 1
  and t.scalar(:alice, 'select count(*) from public.books') = 0);
select t.check('a rejected book can be edited and resubmitted',
  t.affected(:frank, format('update public.books set description = ''Clearer scan'' where id = %L', t.id('b_free'))) = 1);
select t.run(:frank, format('select public.submit_book(%L)', t.id('b_free')));
select t.check('resubmitting clears the old review note',
  (select status from public.books where id = t.id('b_free')) = 'submitted'
  and (select review_note from public.books where id = t.id('b_free')) is null);
select t.run(:admin, format('select public.review_book(%L, true)', t.id('b_free')));
select t.check('approval publishes the book: status, published_at, note cleared',
  (select status from public.books where id = t.id('b_free')) = 'approved'
  and (select published_at from public.books where id = t.id('b_free')) is not null
  and (select review_note from public.books where id = t.id('b_free')) is null);
select t.expect_error('an approved book cannot be reviewed again', :admin,
  format('select public.review_book(%L, false, ''changed my mind'')', t.id('b_free')), 'WRONG_STATUS');
select t.check('approved books are visible to every signed-in user',
  t.scalar(:alice, 'select count(*) from public.books') = 1
  and t.scalar(:ivy, 'select count(*) from public.books') = 1
  and t.scalar(:carol, 'select count(*) from public.books') = 1);
select t.check('approved books are frozen: the publisher cannot edit or delete them',
  t.affected(:frank, format('update public.books set title = ''Sneaky edit'' where id = %L', t.id('b_free'))) = 0
  and t.affected(:frank, format('delete from public.books where id = %L', t.id('b_free'))) = 0);

-- an administrator may not approve a book they own themselves
select t.new_book(:ivy, 'b_ivy', 'free', null, 'Ivy Algebra');
select t.run(:ivy, format('update public.books set file_path = %L, copyright_holder = ''Ivy'', rights_confirmed = true where id = %L',
  'a0000000-0000-0000-0000-000000000009/b_ivy/full.pdf', t.id('b_ivy')));
select t.run(:ivy, format('select public.submit_book(%L)', t.id('b_ivy')));
update public.profiles set is_admin = true where id = :ivy;
select t.expect_error('an administrator cannot review their own book', :ivy,
  format('select public.review_book(%L, true)', t.id('b_ivy')), 'OWN_BOOK');
update public.profiles set is_admin = false where id = :ivy;

-- ================================================================ 5. withdrawing
select t.expect_error('a student cannot withdraw a book', :alice,
  format('select public.withdraw_book(%L)', t.id('b_free')), 'NOT_FOUND');
select t.run(:frank, format('select public.withdraw_book(%L)', t.id('b_free')));
select t.check('withdrawing returns an approved book to draft and hides it from readers',
  (select status from public.books where id = t.id('b_free')) = 'draft'
  and (select published_at from public.books where id = t.id('b_free')) is null
  and t.scalar(:alice, 'select count(*) from public.books where id = ' || quote_literal(t.id('b_free'))) = 0);
select t.run(:frank, format('select public.submit_book(%L)', t.id('b_free')));
select t.run(:admin, format('select public.review_book(%L, true)', t.id('b_free')));

-- ================================================================ 6. publishers
select t.check('readers can see the publisher behind an approved book, even when unverified',
  t.scalar(:alice, format('select count(*) from public.publishers where owner_id = %L', 'a0000000-0000-0000-0000-000000000006')) = 1);
select t.check('administrators can see every publisher',
  t.scalar(:admin, 'select count(*) from public.publishers') = (select count(*) from public.publishers));
select t.expect_error('only administrators can verify publishers', :frank,
  format('select public.set_publisher_verified(%L, true)', (select id from public.publishers where owner_id = :frank)), 'NOT_ADMIN');
select t.run(:admin, format('select public.set_publisher_verified(%L, true)', (select id from public.publishers where owner_id = :frank)));
select t.check('an administrator can verify a publisher',
  (select verified from public.publishers where owner_id = :frank));
select t.run(:admin, format('select public.set_publisher_verified(%L, false)', (select id from public.publishers where owner_id = :frank)));

-- ================================================================ 7. files: who can read what
select t.new_book(:frank, 'b_restricted', 'restricted', null, 'Members Only Physics');
select t.new_book(:frank, 'b_paid', 'paid', 150000, 'Premium Chemistry');
select t.new_book(:frank, 'b_draft', 'free', null, 'Unfinished Biology');
select t.publish(:frank, 'b_restricted', :admin);
select t.publish(:frank, 'b_paid', :admin);
select t.run(:frank, format('update public.books set file_path = %L, cover_path = %L where id = %L',
  'a0000000-0000-0000-0000-000000000006/b_draft/full.pdf', 'a0000000-0000-0000-0000-000000000006/b_draft/cover.png', t.id('b_draft')));

-- Pretend the browser uploaded every file (as the storage service would).
insert into storage.objects (bucket_id, name) values
  ('book-files',  'a0000000-0000-0000-0000-000000000006/b_free/full.pdf'),
  ('book-assets', 'a0000000-0000-0000-0000-000000000006/b_free/cover.png'),
  ('book-assets', 'a0000000-0000-0000-0000-000000000006/b_free/preview.pdf'),
  ('book-files',  'a0000000-0000-0000-0000-000000000006/b_restricted/full.pdf'),
  ('book-files',  'a0000000-0000-0000-0000-000000000006/b_paid/full.pdf'),
  ('book-assets', 'a0000000-0000-0000-0000-000000000006/b_paid/cover.png'),
  ('book-files',  'a0000000-0000-0000-0000-000000000006/b_draft/full.pdf'),
  ('book-assets', 'a0000000-0000-0000-0000-000000000006/b_draft/cover.png');

\set free_file       '''a0000000-0000-0000-0000-000000000006/b_free/full.pdf'''
\set restricted_file '''a0000000-0000-0000-0000-000000000006/b_restricted/full.pdf'''
\set paid_file       '''a0000000-0000-0000-0000-000000000006/b_paid/full.pdf'''
\set draft_file      '''a0000000-0000-0000-0000-000000000006/b_draft/full.pdf'''
\set free_cover      '''a0000000-0000-0000-0000-000000000006/b_free/cover.png'''
\set draft_cover     '''a0000000-0000-0000-0000-000000000006/b_draft/cover.png'''
\set free_preview    '''a0000000-0000-0000-0000-000000000006/b_free/preview.pdf'''

create function t.can_see_file(uid uuid, bucket text, path text) returns boolean language sql as $$
  select t.scalar(uid, format('select count(*) from storage.objects where bucket_id = %L and name = %L', bucket, path)) = 1
$$;

select t.check('free approved book: any signed-in user can open the file',
  t.can_see_file(:alice, 'book-files', :free_file) and t.can_see_file(:ivy, 'book-files', :free_file));
select t.check('the free preview and cover of an approved book are readable',
  t.can_see_file(:alice, 'book-assets', :free_cover) and t.can_see_file(:alice, 'book-assets', :free_preview));
select t.check('restricted book: a user with no institution cannot open the file',
  not t.can_see_file(:alice, 'book-files', :restricted_file) and not t.can_see_file(:ivy, 'book-files', :restricted_file));

insert into public.memberships (institution_id, user_id, role, status) values (:'dave_inst', :alice, 'student', 'pending');
select t.check('restricted book: a PENDING membership does not unlock the file',
  not t.can_see_file(:alice, 'book-files', :restricted_file));
update public.memberships set status = 'active' where user_id = :alice;
select t.check('restricted book: an ACTIVE institution member can open the file; non-members still cannot',
  t.can_see_file(:alice, 'book-files', :restricted_file) and not t.can_see_file(:bob, 'book-files', :restricted_file));
update public.memberships set status = 'pending' where user_id = :alice;
select t.check('restricted book: access ends when the membership is no longer active',
  not t.can_see_file(:alice, 'book-files', :restricted_file));
delete from public.memberships where user_id = :alice;

select t.check('restricted book: an institution owner can open the file too',
  t.can_see_file(:dave, 'book-files', :restricted_file));

select t.check('paid book: readers cannot open the full file yet (payments are not active)',
  not t.can_see_file(:alice, 'book-files', :paid_file) and not t.can_see_file(:ivy, 'book-files', :paid_file));
select t.check('paid book: the cover is still visible so it can be listed',
  t.can_see_file(:alice, 'book-assets', 'a0000000-0000-0000-0000-000000000006/b_paid/cover.png'));
select t.check('paid book: the publisher and the administrator can open the file',
  t.can_see_file(:frank, 'book-files', :paid_file) and t.can_see_file(:admin, 'book-files', :paid_file));
select t.check('unapproved book: readers cannot see its file or cover; the publisher and administrator can',
  not t.can_see_file(:alice, 'book-files', :draft_file) and not t.can_see_file(:ivy, 'book-files', :draft_file)
  and not t.can_see_file(:alice, 'book-assets', :draft_cover)
  and t.can_see_file(:frank, 'book-files', :draft_file) and t.can_see_file(:admin, 'book-files', :draft_file)
  and t.can_see_file(:frank, 'book-assets', :draft_cover));
select t.expect_error('signed-out visitors cannot read any storage object', null,
  'select count(*) from storage.objects', 'permission denied', 'anon');

select t.run(:frank, format('select public.withdraw_book(%L)', t.id('b_free')));
select t.check('withdrawing a book closes access to its file immediately',
  not t.can_see_file(:alice, 'book-files', :free_file) and not t.can_see_file(:alice, 'book-assets', :free_cover));
select t.run(:frank, format('select public.submit_book(%L)', t.id('b_free')));
select t.run(:admin, format('select public.review_book(%L, true)', t.id('b_free')));

-- ================================================================ 8. uploads
select t.check('a publisher can upload into their own folder',
  t.affected(:frank, 'insert into storage.objects (bucket_id, name) values (''book-files'', ''a0000000-0000-0000-0000-000000000006/b_new/full.pdf'')') = 1);
select t.expect_error('a publisher cannot upload into another publisher''s folder', :frank,
  'insert into storage.objects (bucket_id, name) values (''book-files'', ''a0000000-0000-0000-0000-000000000009/evil.pdf'')', 'row-level security');
select t.expect_error('a publisher cannot write outside the book buckets', :frank,
  'insert into storage.objects (bucket_id, name) values (''avatars'', ''a0000000-0000-0000-0000-000000000006/x.png'')', 'row-level security');
select t.expect_error('a student cannot upload, even into a folder named after themselves', :alice,
  'insert into storage.objects (bucket_id, name) values (''book-files'', ''a0000000-0000-0000-0000-000000000001/x.pdf'')', 'row-level security');
insert into storage.objects (bucket_id, name) values ('book-files', 'a0000000-0000-0000-0000-000000000009/ivy.pdf');
select t.check('a publisher cannot delete or overwrite another publisher''s files',
  t.affected(:frank, 'delete from storage.objects where name = ''a0000000-0000-0000-0000-000000000009/ivy.pdf''') = 0
  and t.affected(:frank, 'update storage.objects set name = ''a0000000-0000-0000-0000-000000000006/taken.pdf'' where name = ''a0000000-0000-0000-0000-000000000009/ivy.pdf''') = 0);
select t.check('a publisher can delete their own files',
  t.affected(:frank, 'delete from storage.objects where name = ''a0000000-0000-0000-0000-000000000006/b_new/full.pdf''') = 1);
select t.check('a publisher cannot read another publisher''s unapproved files',
  not t.can_see_file(:frank, 'book-files', 'a0000000-0000-0000-0000-000000000009/ivy.pdf'));

-- ================================================================ 9. buckets
select t.check('both book buckets are private, with size and type limits',
  (select count(*) from storage.buckets where id in ('book-files', 'book-assets') and not public) = 2
  and (select allowed_mime_types from storage.buckets where id = 'book-files') = array['application/pdf']
  and (select file_size_limit from storage.buckets where id = 'book-files') = 52428800);

-- ================================================================ 10. housekeeping
select t.check('updated_at moves forward when a book is edited',
  (select updated_at > created_at from public.books where id = t.id('b_draft')));
select t.check('deleting a draft book is allowed for its publisher only',
  t.affected(:ivy, format('delete from public.books where id = %L', t.id('b_draft'))) = 0
  and t.affected(:frank, format('delete from public.books where id = %L', t.id('b_draft'))) = 1);

\echo
\echo 'ALL PHASE 2 DATABASE CHECKS PASSED'
