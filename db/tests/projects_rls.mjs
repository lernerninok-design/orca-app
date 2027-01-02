import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

// Isolated PostgreSQL engine. This test never connects to Supabase.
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
  const migration = await readFile(new URL('../migrations/20270102120000_create_projects.sql', import.meta.url), 'utf8')
  await db.exec(migration)

  await check('RLS enabled and forced on both tables', async () => {
    const { rows } = await db.query("select relname, relrowsecurity, relforcerowsecurity from pg_class where oid in ('public.projects'::regclass, 'public.project_public_links'::regclass) order by relname")
    assert.deepEqual(rows, [
      { relname: 'project_public_links', relrowsecurity: true, relforcerowsecurity: true },
      { relname: 'projects', relrowsecurity: true, relforcerowsecurity: true },
    ])
  })
  await check('only project fields editable by authenticated users', async () => {
    const { rows } = await db.query("select attname from pg_attribute where attrelid = 'public.projects'::regclass and attnum > 0 and not attisdropped and has_column_privilege('authenticated', 'public.projects', attname, 'UPDATE') order by attname")
    assert.deepEqual(rows.map(row => row.attname), ['deadline', 'description', 'status', 'title'])
  })
  await denied('anonymous direct project read blocked', () => session('anon', null, 'select * from public.projects'))
  await denied('anonymous direct link read blocked', () => session('anon', null, 'select * from public.project_public_links'))
  await denied('anonymous project insertion blocked', () => session('anon', null, "insert into public.projects (title) values ('Public write')"))
  await denied('authenticated session without owner cannot insert', () => session('authenticated', null, "insert into public.projects (title) values ('No owner')"))
  await check('unknown public token returns no project', async () => {
    const result = await session('anon', null, "select * from public.read_shared_project('99999999-9999-4999-8999-999999999999')")
    assert.equal(result.rows.length, 0)
  })

  const aliceProject = (await session('authenticated', alice, 'insert into public.projects (title, description, deadline) values ($1, $2, $3) returning *', ['Alice project', 'Private details', '2027-02-01'])).rows[0]
  const bobProject = (await session('authenticated', bob, 'insert into public.projects (title) values ($1) returning *', ['Bob project'])).rows[0]
  await check('generated owner, draft status and optional deadline', () => {
    assert.equal(aliceProject.user_id, alice)
    assert.equal(aliceProject.status, 'draft')
    assert.ok(aliceProject.created_at)
    assert.equal(bobProject.deadline, null)
  })
  await check('owners see only their own projects', async () => {
    assert.deepEqual((await session('authenticated', alice, 'select id from public.projects')).rows.map(row => row.id), [aliceProject.id])
    assert.deepEqual((await session('authenticated', bob, 'select id from public.projects')).rows.map(row => row.id), [bobProject.id])
  })
  await denied('whitespace-only project title rejected', () => session('authenticated', alice, 'insert into public.projects (title) values ($1)', [' \t\n ']), '23514')
  await denied('project title longer than 200 rejected', () => session('authenticated', alice, 'insert into public.projects (title) values ($1)', ['A'.repeat(201)]), '23514')
  await denied('project description longer than 5000 rejected', () => session('authenticated', alice, 'insert into public.projects (title, description) values ($1, $2)', ['Long', 'D'.repeat(5001)]), '23514')
  await denied('client cannot choose initial status', () => session('authenticated', alice, "insert into public.projects (title, status) values ('Bad', 'completed')"))
  await denied('client cannot set owner', () => session('authenticated', alice, 'insert into public.projects (user_id, title) values ($1, $2)', [bob, 'Bad']))
  await denied('client cannot change owner', () => session('authenticated', alice, 'update public.projects set user_id = $1 where id = $2', [bob, aliceProject.id]))
  await denied('invalid project status rejected', () => session('authenticated', alice, 'update public.projects set status = $1 where id = $2', ['unknown', aliceProject.id]), '23514')
  await check('owner can update status and deadline without changing created_at', async () => {
    const result = await session('authenticated', alice, 'update public.projects set status = $1, deadline = $2 where id = $3 returning *', ['in_progress', '2027-02-08', aliceProject.id])
    assert.equal(result.rows[0].status, 'in_progress')
    assert.equal(result.rows[0].created_at.toISOString(), aliceProject.created_at.toISOString())
  })
  await check('foreign update and delete affect zero rows', async () => {
    assert.equal((await session('authenticated', bob, 'update public.projects set title = $1 where id = $2 returning id', ['Stolen', aliceProject.id])).rows.length, 0)
    assert.equal((await session('authenticated', bob, 'delete from public.projects where id = $1 returning id', [aliceProject.id])).rows.length, 0)
  })

  await denied('another user cannot share owner project', () => session('authenticated', bob, 'insert into public.project_public_links (project_id) values ($1)', [aliceProject.id]), '23503')
  const link = (await session('authenticated', alice, 'insert into public.project_public_links (project_id) values ($1) returning *', [aliceProject.id])).rows[0]
  await check('share token generated for project owner', () => {
    assert.equal(link.owner_id, alice)
    assert.match(link.token, /^[0-9a-f-]{36}$/)
  })
  await denied('client cannot choose share token', () => session('authenticated', alice, 'insert into public.project_public_links (project_id, token) values ($1, $2)', [bobProject.id, '33333333-3333-4333-8333-333333333333']))
  await check('anonymous token read exposes only safe project columns', async () => {
    const result = await session('anon', null, 'select * from public.read_shared_project($1)', [link.token])
    assert.equal(result.rows.length, 1)
    assert.deepEqual(Object.keys(result.rows[0]), ['id', 'title', 'description', 'status', 'deadline', 'created_at'])
    assert.equal(result.rows[0].title, 'Alice project')
  })
  await check('another user cannot see or revoke owner link', async () => {
    assert.equal((await session('authenticated', bob, 'select token from public.project_public_links where project_id = $1', [aliceProject.id])).rows.length, 0)
    assert.equal((await session('authenticated', bob, 'delete from public.project_public_links where project_id = $1 returning token', [aliceProject.id])).rows.length, 0)
  })
  await check('owner revocation closes public access', async () => {
    assert.equal((await session('authenticated', alice, 'delete from public.project_public_links where project_id = $1 returning token', [aliceProject.id])).rows.length, 1)
    assert.equal((await session('anon', null, 'select * from public.read_shared_project($1)', [link.token])).rows.length, 0)
  })
  await check('deleting a project removes its public link', async () => {
    const bobLink = (await session('authenticated', bob, 'insert into public.project_public_links (project_id) values ($1) returning token', [bobProject.id])).rows[0]
    assert.equal((await session('anon', null, 'select * from public.read_shared_project($1)', [bobLink.token])).rows.length, 1)
    await session('authenticated', bob, 'delete from public.projects where id = $1', [bobProject.id])
    assert.equal((await session('anon', null, 'select * from public.read_shared_project($1)', [bobLink.token])).rows.length, 0)
  })

  for (const step of steps) console.log(step)
  console.log(`RESULT ${steps.length} passed, 0 failed`)
} finally {
  await db.close()
}
