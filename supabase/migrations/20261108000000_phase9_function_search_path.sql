-- Phase 9: pin the search path on four trigger functions (Supabase security advisor warning).
alter function public.set_updated_at() set search_path = public;
alter function public.enforce_class_limit() set search_path = public;
alter function public.enforce_deck_limit() set search_path = public;
alter function public.enforce_card_limit() set search_path = public;
