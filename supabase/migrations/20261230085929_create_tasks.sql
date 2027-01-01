begin;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id),
  title text not null,
  description text,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  -- Include Unicode spaces not covered by PostgreSQL's POSIX space class.
  constraint tasks_title_nonblank check (title ~ U&'[^[:space:]\00A0\1680\2007\202F\FEFF]'),
  constraint tasks_title_length check (char_length(title) <= 200),
  constraint tasks_description_length check (description is null or char_length(description) <= 5000)
);

create index tasks_user_created_id_idx on public.tasks (user_id, created_at desc, id desc);

alter table public.tasks enable row level security;
alter table public.tasks force row level security;

create policy tasks_select_own on public.tasks
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy tasks_insert_own on public.tasks
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy tasks_update_own on public.tasks
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy tasks_delete_own on public.tasks
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.tasks from public, anon, authenticated;
grant select on public.tasks to authenticated;
grant insert (title, description) on public.tasks to authenticated;
grant update (title, description, completed) on public.tasks to authenticated;
grant delete on public.tasks to authenticated;

commit;
