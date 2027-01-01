import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

// Run against an isolated, in-memory PostgreSQL engine. No Supabase connection is used.
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const db = new PGlite()
await db.waitReady

const alice = '11111111-1111-4111-8111-111111111111'
const bob = '22222222-2222-4222-8222-222222222222'
const steps = []

async function session(role, userId, sql, params = []) {
  await db.exec('begin')
  try {
    await db.exec(`set local role ${role}`)
    if (userId) await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId])
    const result = await db.query(sql, params)
    await db.exec('commit')
    return result
  } catch (error) {
    await db.exec('rollback')
    throw error
  }
}

async function check(name, run) {
  await run()
  steps.push(`PASS ${name}`)
}

async function denied(name, run, code = '42501') {
  await check(name, async () => {
    await assert.rejects(run, error => error.code === code)
  })
}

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
  const migration = await readFile(new URL('../migrations/202612290001_create_tasks.sql', import.meta.url), 'utf8')
  await db.exec(migration)

  await check('RLS enabled and forced', async () => {
    const { rows } = await db.query("select relrowsecurity, relforcerowsecurity from pg_class where oid = 'public.tasks'::regclass")
    assert.deepEqual(rows[0], { relrowsecurity: true, relforcerowsecurity: true })
  })
  await check('four operation-specific policies', async () => {
    const { rows } = await db.query("select cmd from pg_policies where schemaname = 'public' and tablename = 'tasks' order by cmd")
    assert.deepEqual(rows.map(row => row.cmd), ['DELETE', 'INSERT', 'SELECT', 'UPDATE'])
  })
  await check('owner and newest-first index exists', async () => {
    const { rows } = await db.query("select indexdef from pg_indexes where schemaname = 'public' and tablename = 'tasks' and indexname = 'tasks_user_created_id_idx'")
    assert.match(rows[0].indexdef, /\(user_id, created_at DESC, id DESC\)/)
  })
  await check('only approved columns editable', async () => {
    const { rows } = await db.query("select attname from pg_attribute where attrelid = 'public.tasks'::regclass and attnum > 0 and not attisdropped and has_column_privilege('authenticated', 'public.tasks', attname, 'UPDATE') order by attname")
    assert.deepEqual(rows.map(row => row.attname), ['completed', 'description', 'title'])
  })
  await check('only title and description insertable by the client', async () => {
    const { rows } = await db.query("select attname from pg_attribute where attrelid = 'public.tasks'::regclass and attnum > 0 and not attisdropped and has_column_privilege('authenticated', 'public.tasks', attname, 'INSERT') order by attname")
    assert.deepEqual(rows.map(row => row.attname), ['description', 'title'])
  })
  await denied('anonymous read blocked', () => session('anon', null, 'select * from public.tasks'))
  await denied('anonymous insert blocked', () => session('anon', null, "insert into public.tasks (title) values ('No session')"))
  await denied('anonymous update blocked', () => session('anon', null, "update public.tasks set title = 'No session'"))
  await denied('anonymous delete blocked', () => session('anon', null, 'delete from public.tasks'))
  await check('authenticated role without user claim sees no rows', async () => {
    assert.equal((await session('authenticated', null, 'select * from public.tasks')).rows.length, 0)
  })
  await denied('authenticated role without user claim cannot insert', () => session('authenticated', null, "insert into public.tasks (title) values ('No identity')"))

  const aliceRow = (await session('authenticated', alice, 'insert into public.tasks (title) values ($1) returning *', ['Alice task'])).rows[0]
  const bobRow = (await session('authenticated', bob, 'insert into public.tasks (title, description) values ($1, $2) returning *', ['Bob task', 'Private'])).rows[0]
  await check('owner default, generated fields, optional description, active default', () => {
    assert.equal(aliceRow.user_id, alice)
    assert.equal(aliceRow.completed, false)
    assert.equal(aliceRow.description, null)
    assert.match(aliceRow.id, /^[0-9a-f-]{36}$/)
    assert.ok(aliceRow.created_at)
  })
  await check('Alice sees only Alice task and Bob sees only Bob task', async () => {
    assert.deepEqual((await session('authenticated', alice, 'select id from public.tasks')).rows.map(row => row.id), [aliceRow.id])
    assert.deepEqual((await session('authenticated', bob, 'select id from public.tasks')).rows.map(row => row.id), [bobRow.id])
  })
  await denied('whitespace-only title rejected', () => session('authenticated', alice, 'insert into public.tasks (title) values ($1)', [' \t\n ']), '23514')
  await denied('Unicode whitespace-only title rejected', () => session('authenticated', alice, 'insert into public.tasks (title) values ($1)', ['\u00a0\u202f\ufeff']), '23514')
  await denied('null title rejected', () => session('authenticated', alice, 'insert into public.tasks (title) values (null)'), '23502')
  await denied('direct completed insert blocked; new tasks start active', () => session('authenticated', alice, 'insert into public.tasks (title, completed) values ($1, true)', ['No status']))
  await check('title of 200 characters accepted', async () => {
    assert.equal((await session('authenticated', alice, 'insert into public.tasks (title) values ($1) returning id', ['T'.repeat(200)])).rows.length, 1)
  })
  await denied('title of 201 characters rejected', () => session('authenticated', alice, 'insert into public.tasks (title) values ($1)', ['T'.repeat(201)]), '23514')
  await check('description of 5000 characters accepted', async () => {
    assert.equal((await session('authenticated', alice, 'insert into public.tasks (title, description) values ($1, $2) returning id', ['Long description', 'D'.repeat(5000)])).rows.length, 1)
  })
  await denied('description of 5001 characters rejected', () => session('authenticated', alice, 'insert into public.tasks (title, description) values ($1, $2)', ['Long description', 'D'.repeat(5001)]), '23514')
  await denied('unknown owner violates foreign key', () => db.query('insert into public.tasks (user_id, title) values ($1, $2)', ['99999999-9999-4999-8999-999999999999', 'Orphan']), '23503')

  await denied('direct owner insert blocked by column grant', () => session('authenticated', alice, 'insert into public.tasks (user_id, title) values ($1, $2)', [bob, 'Impersonation']))
  await denied('direct id insert blocked by column grant', () => session('authenticated', alice, 'insert into public.tasks (id, title) values ($1, $2)', ['33333333-3333-4333-8333-333333333333', 'Custom ID']))
  await denied('direct created_at insert blocked by column grant', () => session('authenticated', alice, 'insert into public.tasks (created_at, title) values ($1, $2)', ['2000-01-01T00:00:00Z', 'Custom date']))
  await db.exec('grant insert (user_id) on public.tasks to authenticated')
  await denied('RLS rejects cross-owner insert even with temporary column grant', () => session('authenticated', alice, 'insert into public.tasks (user_id, title) values ($1, $2)', [bob, 'Impersonation']))
  await db.exec('revoke insert (user_id) on public.tasks from authenticated')

  await check('own editable fields change without changing creation time', async () => {
    const result = await session('authenticated', alice, 'update public.tasks set title = $1, description = $2, completed = true where id = $3 returning *', ['Changed', 'Details', aliceRow.id])
    assert.equal(result.rows.length, 1)
    assert.equal(result.rows[0].created_at.toISOString(), aliceRow.created_at.toISOString())
    assert.equal(result.rows[0].completed, true)
  })
  await denied('whitespace title rejected on update', () => session('authenticated', alice, 'update public.tasks set title = $1 where id = $2', [' \t ', aliceRow.id]), '23514')
  await denied('oversized description rejected on update', () => session('authenticated', alice, 'update public.tasks set description = $1 where id = $2', ['D'.repeat(5001), aliceRow.id]), '23514')
  await check('foreign update affects zero rows', async () => {
    assert.equal((await session('authenticated', alice, 'update public.tasks set title = $1 where id = $2 returning id', ['Stolen', bobRow.id])).rows.length, 0)
  })
  for (const field of ['id', 'user_id', 'created_at']) {
    const value = field === 'id' ? '33333333-3333-4333-8333-333333333333' : field === 'user_id' ? bob : '2000-01-01T00:00:00Z'
    await denied(`direct ${field} update blocked by column grant`, () => session('authenticated', alice, `update public.tasks set ${field} = $1 where id = $2`, [value, aliceRow.id]))
  }
  await db.exec('grant update (user_id) on public.tasks to authenticated')
  await denied('RLS rejects owner transfer even with temporary column grant', () => session('authenticated', alice, 'update public.tasks set user_id = $1 where id = $2', [bob, aliceRow.id]))
  await db.exec('revoke update (user_id) on public.tasks from authenticated')

  await check('foreign delete affects zero rows', async () => {
    assert.equal((await session('authenticated', alice, 'delete from public.tasks where id = $1 returning id', [bobRow.id])).rows.length, 0)
  })
  await check('owner delete succeeds and other owner task remains', async () => {
    assert.equal((await session('authenticated', alice, 'delete from public.tasks where id = $1 returning id', [aliceRow.id])).rows.length, 1)
    assert.deepEqual((await session('authenticated', bob, 'select id from public.tasks')).rows.map(row => row.id), [bobRow.id])
  })

  for (const step of steps) console.log(step)
  console.log(`RESULT ${steps.length} passed, 0 failed`)
} finally {
  await db.close()
}
