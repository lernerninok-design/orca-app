begin;

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id),
  title text not null,
  description text,
  status text not null default 'draft',
  deadline date,
  created_at timestamptz not null default now(),
  constraint projects_owner_identity unique (id, user_id),
  constraint projects_title_nonblank check (title ~ U&'[^[:space:]\00A0\1680\2007\202F\FEFF]'),
  constraint projects_title_length check (char_length(title) <= 200),
  constraint projects_description_length check (description is null or char_length(description) <= 5000),
  constraint projects_status_valid check (status in ('draft', 'in_progress', 'completed', 'cancelled'))
);

create index projects_user_created_id_idx on public.projects (user_id, created_at desc, id desc);

alter table public.projects enable row level security;
alter table public.projects force row level security;

create policy projects_select_own on public.projects
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy projects_insert_own on public.projects
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy projects_update_own on public.projects
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy projects_delete_own on public.projects
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.projects from public, anon, authenticated;
grant select on public.projects to authenticated;
grant insert (title, description, deadline) on public.projects to authenticated;
grant update (title, description, status, deadline) on public.projects to authenticated;
grant delete on public.projects to authenticated;

create table public.project_public_links (
  project_id uuid primary key,
  owner_id uuid not null default auth.uid(),
  token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(),
  constraint project_public_links_owned_project foreign key (project_id, owner_id)
    references public.projects (id, user_id) on delete cascade
);

alter table public.project_public_links enable row level security;
alter table public.project_public_links force row level security;

create policy project_links_select_own on public.project_public_links
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy project_links_insert_own on public.project_public_links
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy project_links_delete_own on public.project_public_links
  for delete to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.project_public_links from public, anon, authenticated;
grant select on public.project_public_links to authenticated;
grant insert (project_id) on public.project_public_links to authenticated;
grant delete on public.project_public_links to authenticated;

create function public.read_shared_project(share_token uuid)
returns table (
  id uuid,
  title text,
  description text,
  status text,
  deadline date,
  created_at timestamptz
)
language sql stable security definer
set search_path = ''
as $$
  select p.id, p.title, p.description, p.status, p.deadline, p.created_at
  from public.project_public_links as l
  join public.projects as p on p.id = l.project_id
  where l.token = share_token
$$;

revoke all on function public.read_shared_project(uuid) from public, anon, authenticated;
grant execute on function public.read_shared_project(uuid) to anon, authenticated;

commit;
