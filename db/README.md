# Orca task database

`migrations/202612290001_create_tasks.sql` is the approved Stage 3 PostgreSQL migration. It was applied unchanged to the Orca Supabase project at Stage 4 checkpoint 1. Supabase recorded it as version `20261230085929`; the byte-identical file for future migration tooling is `../supabase/migrations/20261230085929_create_tasks.sql` (SHA-256 `4f7302ec56014dfd6b2c3e5cc6d63bb04f396c63a178122ca45c7df6ef501363`). The migration relies on Supabase's `auth.users`, `auth.uid()`, `anon`, and `authenticated`.

The table contains `id`, `user_id`, `title`, nullable `description`, `completed`, and `created_at`. The owner is set from `auth.uid()` by default. The title must contain a non-whitespace character and have at most 200 characters; the description may be null or empty and has at most 5,000 characters. New tasks start active. The `(user_id, created_at DESC, id DESC)` index supports the approved newest-first list.

RLS is enabled and forced. Separate SELECT, INSERT, UPDATE, and DELETE policies check `user_id = auth.uid()`; UPDATE checks both the existing and new row. The `authenticated` role can SELECT and DELETE tasks, INSERT only `title`, `description`, and (after the project-tasks migration) `project_id`, and UPDATE only `title`, `description`, and `completed`. This makes every new task active. The `anon` role receives no task privileges. Direct attempts to set or change `id`, `user_id`, or `created_at` are rejected by column permissions.

`tests/rls_isolation.mjs` creates an in-memory PostgreSQL database, local stand-ins for the Supabase auth schema and roles, applies the unmodified migration, then simulates two user identities and an anonymous request. It uses PGlite only for local verification. When `@electric-sql/pglite` is available to Node, run from `build/app`:

```sh
node db/tests/rls_isolation.mjs
```

The Projects migration and its public-link isolation are checked independently with `node db/tests/projects_rls.mjs`. Run all local database checks with `npm run test:db`.

`migrations/20270102130000_add_project_tasks.sql` adds a nullable project association to tasks and a token-gated read-only public task view. Project deletion cascades to its tasks; existing ungrouped tasks remain. `tests/project_tasks_rls.mjs` verifies the new ownership, public-read and cascade behavior locally as part of `npm run test:db`. The owner approved the production migration, applied as `20270102095834_add_project_tasks`. The project migration is recorded as `20270102091604_create_projects`. Byte-identical SQL files under `supabase/migrations/` use these actual Supabase versions; the logical names under `db/migrations/` remain the isolated-test inputs. Do not reapply either migration.

Alternatively, point `PGLITE_MODULE` to an existing local PGlite ESM build. No Supabase credentials or network connection are used by this test. It checks direct SQL behavior, including denied cross-user operations and service-field changes. It does not replace testing in the eventual Supabase project with real accounts, JWTs, and PostgREST requests.

All three migrations are already applied to project `cmozyvjncfyzvriyccdj`. Do not reapply it. Continue any future schema work with a new versioned migration and repeat the isolation checks against the target environment. Keep service-role credentials out of the frontend.
