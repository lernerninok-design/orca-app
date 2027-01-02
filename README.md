# Orca MVP application

Local React + Vite + TypeScript application. This folder is separate from the AI agent infrastructure in `build/core`, `build/skills`, `build/knowledge`, and `build/memory`.

## Structure

- `index.html` — browser entry document.
- `src/main.tsx` — React browser entry point.
- `src/app/` — application composition and route declarations.
- `src/pages/` — fallback page for unknown routes.
- `src/shared/` — shared route paths, branding, and browser-safe Supabase client.
- `src/features/auth/` — registration, confirmation, sign-in, sign-out, password recovery, and task route guard.
- `src/features/tasks/` — task view, dialogs, and Supabase task requests.
- `db/migrations/` — approved Stage 3 PostgreSQL task schema and RLS policies.
- `supabase/migrations/` — byte-identical deployed migration, named with Supabase's recorded version.
- `db/tests/` — local SQL isolation checks; see `db/README.md`.
- `public/` — static assets if needed later.

## Local commands

```sh
npm install
npm run dev
npm run build
npm run lint
```

The routes are `/login`, `/register`, `/confirm-pending`, `/auth/confirm`, `/forgot-password`, `/reset-password`, and `/tasks`. `/` redirects to `/login`. `/tasks` requires an account with a confirmed email. The Auth callback and redirect setup is described in `src/features/auth/README.md`.

At Stage 4 checkpoint 2, authentication uses Supabase. Place the project URL and publishable key in `.env.local` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. The file is ignored by Git. Never place privileged keys in this browser application.

At Stage 4 checkpoint 3, the task screen loads and changes the signed-in user's tasks in Supabase. Reloading and signing in again fetch the saved data. Two-account isolation verification belongs to checkpoint 4. The GitHub Pages deployment builds from `main` using `.github/workflows/deploy.yml`. The production base path is `/orca-app/`; local development remains at `/`. Deployment requires the two browser-safe Supabase values in GitHub Actions and the exact published Auth redirect URLs. GitHub Pages deployment status is reported separately from the build.

## Maintenance and releases

Track work in GitHub Issues. Use one task branch (`fix/issue-<number>-<name>` or `feature/issue-<number>-<name>`) and one pull request against `main`; do not push directly to main. Run local lint, TypeScript/build, available relevant tests and browser regression checks. Do not run destructive production tests or apply database changes without separate owner approval.

The PR workflow `.github/workflows/pr-check.yml` validates lint, TypeScript, Vite build, static route entry files and entry assets using non-production placeholder values. It does not deploy or access Supabase. This is not proof of live functionality or security.

The owner reviews and merges the PR after checks pass. The existing `.github/workflows/deploy.yml` automatically builds and deploys GitHub Pages after a push to main. Check the relevant Actions run and the live site before reporting a successful release. A failed build does not deploy; fix failures through another PR. No automatic merge.

## Icon credit

The task interface uses [Solar Icons Linear](https://solar-icons.dev/ru/icons?view=grouped&style=linear) by [480 Design](https://www.figma.com/community/file/1166831539721848736/solar-icons-set), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The icons are provided through the official `@solar-icons/react` package.
