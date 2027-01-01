# Tasks

Stage 4 checkpoint 3 loads and changes tasks through the signed-in browser's Supabase client. The database supplies each new task's ID, owner, Active status, and creation time. The client sends only title and optional description when creating a task, and checks that edit, status, and delete operations actually returned an affected row. Existing RLS policies enforce ownership.

The page preserves the approved Active and Completed sections, newest-first ordering, confirmation before deletion, and visible loading, empty, success, and error states. Form inputs enforce the approved 200-character title and 5,000-character description limits; the database repeats those checks.
