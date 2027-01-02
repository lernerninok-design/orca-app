begin;

alter table public.tasks
  add column project_id uuid,
  add constraint tasks_project_owner_fkey foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade;

create index tasks_owner_project_created_idx
  on public.tasks (user_id, project_id, created_at desc, id desc);

-- New tasks may be placed in an owned project. Project membership cannot be edited later.
grant insert (project_id) on public.tasks to authenticated;

create function public.read_shared_project_tasks(share_token uuid)
returns table (
  id uuid,
  title text,
  description text,
  completed boolean,
  created_at timestamptz
)
language sql stable security definer
set search_path = ''
as $$
  select t.id, t.title, t.description, t.completed, t.created_at
  from public.project_public_links as l
  join public.tasks as t on t.project_id = l.project_id and t.user_id = l.owner_id
  where l.token = share_token
  order by t.created_at desc, t.id desc
$$;

revoke all on function public.read_shared_project_tasks(uuid) from public, anon, authenticated;
grant execute on function public.read_shared_project_tasks(uuid) to anon, authenticated;

commit;
