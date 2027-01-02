import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const db = new PGlite()
await db.waitReady
const alice = '11111111-1111-4111-8111-111111111111'
const bob = '22222222-2222-4222-8222-222222222222'
const passed = []
async function session(role, userId, query, params = []) {
  await db.exec('begin')
  try {
    await db.exec(`set local role ${role}`)
    if (userId) await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId])
    const result = await db.query(query, params)
    await db.exec('commit')
    return result
  } catch (error) { await db.exec('rollback'); throw error }
}
async function check(name, run) { await run(); passed.push(name) }
async function denied(name, run, code = '42501') { await check(name, () => assert.rejects(run, error => error.code === code)) }
try {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid() to authenticated;
    insert into auth.users (id) values ('${alice}'), ('${bob}');
  `)
  for (const name of ['202612290001_create_tasks.sql', '20270102120000_create_projects.sql', '20270102130000_add_project_tasks.sql']) {
    await db.exec(await readFile(new URL(`../migrations/${name}`, import.meta.url), 'utf8'))
  }
  const aliceProject = (await session('authenticated', alice, "insert into public.projects (title) values ('Alice project') returning id")).rows[0].id
  const bobProject = (await session('authenticated', bob, "insert into public.projects (title) values ('Bob project') returning id")).rows[0].id
  const aliceTask = (await session('authenticated', alice, "insert into public.tasks (title, project_id) values ('Project task', $1) returning *", [aliceProject])).rows[0]
  const looseTask = (await session('authenticated', alice, "insert into public.tasks (title) values ('General task') returning *")).rows[0]
  await check('owned project task is linked and visible in general task list', async () => {
    assert.equal(aliceTask.project_id, aliceProject)
    assert.equal(looseTask.project_id, null)
    assert.equal((await session('authenticated', alice, 'select id from public.tasks')).rows.length, 2)
  })
  await check('project view filters to its own tasks', async () => {
    const rows = (await session('authenticated', alice, 'select id from public.tasks where project_id=$1', [aliceProject])).rows
    assert.deepEqual(rows.map(row => row.id), [aliceTask.id])
  })
  await denied('another owner cannot insert into a foreign project', () => session('authenticated', bob, "insert into public.tasks (title, project_id) values ('Intrusion', $1)", [aliceProject]), '23503')
  await denied('owner cannot link a task to a foreign project', () => session('authenticated', alice, "insert into public.tasks (title, project_id) values ('Intrusion', $1)", [bobProject]), '23503')
  await denied('project membership cannot be edited', () => session('authenticated', alice, 'update public.tasks set project_id=$1 where id=$2', [bobProject, aliceTask.id]))
  await denied('anonymous task table read remains blocked', () => session('anon', null, 'select * from public.tasks'))
  await denied('anonymous task table write remains blocked', () => session('anon', null, "insert into public.tasks (title) values ('Intrusion')"))
  await check('anonymous unknown share token returns no tasks', async () => {
    const rows = (await session('anon', null, "select * from public.read_shared_project_tasks('99999999-9999-4999-8999-999999999999')")).rows
    assert.equal(rows.length, 0)
  })
  const token = (await session('authenticated', alice, 'insert into public.project_public_links (project_id) values ($1) returning token', [aliceProject])).rows[0].token
  await check('public link reveals only linked task safe fields', async () => {
    const rows = (await session('anon', null, 'select * from public.read_shared_project_tasks($1)', [token])).rows
    assert.equal(rows.length, 1)
    assert.deepEqual(Object.keys(rows[0]), ['id', 'title', 'description', 'completed', 'created_at'])
    assert.equal(rows[0].title, 'Project task')
  })
  await check('revoke hides tasks from public link', async () => {
    await session('authenticated', alice, 'delete from public.project_public_links where project_id=$1', [aliceProject])
    assert.equal((await session('anon', null, 'select * from public.read_shared_project_tasks($1)', [token])).rows.length, 0)
  })
  await check('deleting project cascades to its tasks but preserves general tasks', async () => {
    await session('authenticated', alice, 'delete from public.projects where id=$1', [aliceProject])
    const rows = (await session('authenticated', alice, 'select id from public.tasks')).rows
    assert.deepEqual(rows.map(row => row.id), [looseTask.id])
  })
  for (const name of passed) console.log(`PASS ${name}`)
  console.log(`RESULT ${passed.length} passed, 0 failed`)
} finally { await db.close() }
