# Authentication

Stage 4, checkpoint 2 uses Supabase Auth with email and password. The browser client uses the implicit link flow. Confirmation links return to `/auth/confirm`; recovery links return to `/reset-password`. Both callback screens validate the link and remove token parameters from the address bar before making another request.

The route guard checks the current account with Supabase and allows `/tasks` only when its email is confirmed. The task screen loads and changes records through Supabase under the existing RLS policies.

Supabase Auth URL configuration must allow these exact local redirect URLs:

- `http://127.0.0.1:5173/auth/confirm`
- `http://127.0.0.1:5173/reset-password`

Local Vite uses port 5173 and host `127.0.0.1`. Add published URLs only when publication is separately authorized. Keep the local `.env.local` limited to `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.

GitHub Pages production redirect URLs (to allow only with owner approval):

- `https://lernerninok-design.github.io/orca-app/auth/confirm/`
- `https://lernerninok-design.github.io/orca-app/reset-password/`

The production Site URL is `https://lernerninok-design.github.io/orca-app/`. Local redirect addresses above remain unchanged.
