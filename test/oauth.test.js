import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createZoo } from '../src/server.js'

const callback = 'http://127.0.0.1:43210/callback/abcDEF_123'
const verifier = randomBytes(32).toString('base64url')
const challenge = createHash('sha256').update(verifier).digest('base64url')
const registration = {
  client_name: 'Codex',
  token_endpoint_auth_method: 'none',
  response_types: ['code'],
  grant_types: ['authorization_code', 'refresh_token'],
  redirect_uris: [callback],
  application_type: 'native',
}
const bearer = (token) => ({ Authorization: 'Bearer ' + token })
async function fixture(t, persist = false) {
  const dir = persist && mkdtempSync(join(tmpdir(), 'zoo-oauth-'))
  const path = dir ? join(dir, 'zoo.sqlite') : ':memory:'
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port,
    resource = base + '/mcp'
  let zoo = createZoo({ base, path })
  server.on('request', (req, res) => zoo.app(req, res))
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    zoo.close()
    if (dir) rmSync(dir, { recursive: true, force: true })
  })
  const restart = (fn = () => {}) => {
    zoo.close()
    const db = new DatabaseSync(path)
    try {
      fn(db)
    } finally {
      db.close()
      zoo = createZoo({ base, path })
    }
  }
  const get = (path, token) => fetch(base + path, { redirect: 'manual', headers: token ? bearer(token) : {} })
  const post = (path, data, token) =>
    fetch(base + path, {
      method: 'POST',
      redirect: 'manual',
      body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json', ...(token && bearer(token)) },
    })
  const form = (data, path = '/token') =>
    fetch(base + path, { method: 'POST', body: new URLSearchParams(data) })
  const { id, token } = await (await post('/api/session', {})).json()
  const { client_id } = await (await post('/register', registration)).json()
  const start = (extra = {}) =>
    get(
      '/authorize?' +
        new URLSearchParams({
          client_id,
          response_type: 'code',
          redirect_uri: callback,
          resource,
          code_challenge: challenge,
          code_challenge_method: 'S256',
          state: 'ok & +?',
          scope: 'zoo:write',
          ...extra,
        }),
    )
  const pending = async () => {
    const result = await start()
    assert.equal(result.status, 302)
    assert.equal(result.headers.get('cache-control'), 'no-store')
    const location = result.headers.get('location')
    assert.match(location, /^\/#authorize=[\w-]{43}$/)
    return location.split('=')[1]
  }
  const approve = (request, allow = true, key = token) => post('/api/approve', { request, allow }, key)
  const code = async (request) => {
    const { redirect } = await (await approve(request ?? (await pending()))).json()
    const url = new URL(redirect)
    assert.equal(url.origin + url.pathname, callback)
    assert.equal(url.searchParams.get('state'), 'ok & +?')
    assert.equal(url.searchParams.get('iss'), base)
    return url.searchParams.get('code')
  }
  const exchange = (code, extra = {}) =>
    form({
      client_id,
      resource,
      grant_type: 'authorization_code',
      redirect_uri: callback,
      code,
      code_verifier: verifier,
      ...extra,
    })
  const refresh = (token, extra = {}) =>
    form({ client_id, grant_type: 'refresh_token', refresh_token: token, ...extra })
  return {
    id,
    token,
    base,
    resource,
    client_id,
    get,
    post,
    form,
    start,
    pending,
    approve,
    code,
    exchange,
    refresh,
    restart,
  }
}

test('A public URL discovers OAuth, then a browser grants only that animal’s two MCP tools', async (t) => {
  const f = await fixture(t)
  const reply = await f.get('/mcp')
  assert.equal(reply.status, 401)
  const path = '/.well-known/oauth-protected-resource/mcp'
  assert.ok(reply.headers.get('www-authenticate').includes('resource_metadata="' + f.base + path + '"'))
  for (const name of [path, '/.well-known/oauth-protected-resource']) {
    const info = await (await f.get(name)).json()
    assert.equal(info.resource, f.resource)
    assert.deepEqual(info.authorization_servers, [f.base])
  }
  const metadata = await (await f.get('/.well-known/oauth-authorization-server')).json()
  assert.equal(metadata.issuer, f.base)
  assert.equal(metadata.registration_endpoint, f.base + '/register')
  assert.deepEqual(metadata.code_challenge_methods_supported, ['S256'])
  assert.deepEqual(metadata.token_endpoint_auth_methods_supported, ['none'])
  assert.equal(metadata.authorization_response_iss_parameter_supported, true)
  const auth = await f.exchange(await f.code())
  assert.equal(auth.status, 200)
  assert.equal(auth.headers.get('cache-control'), 'no-store')
  const { access_token, refresh_token, scope } = await auth.json()
  assert.equal(scope, 'zoo:write')
  for (const path of ['/api/me', '/mcp/' + f.id]) assert.equal((await f.get(path, access_token)).status, 401)
  assert.equal((await f.get('/mcp', refresh_token)).status, 401)
  assert.equal((await f.post('/webhook', {}, access_token)).status, 401)
  const rpc = async (method, params = {}) => {
    const result = await fetch(f.resource, {
      method: 'POST',
      headers: {
        ...bearer(access_token),
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    })
    assert.equal(result.status, 200)
    return (await result.json()).result
  }
  const { tools } = await rpc('tools/list')
  assert.deepEqual(tools.map((t) => t.name).sort(), ['zoo_appearance', 'zoo_share'])
  for (const [name, args] of [
    ['zoo_appearance', { name: '小白' }],
    ['zoo_share', { url: 'https://example.org/' }],
  ]) {
    const denied = await rpc('tools/call', { name, arguments: args })
    assert.equal(denied.isError, true)
  }
  assert.equal((await (await f.get('/api/me', f.token)).json()).hasAnimal, false)
  assert.equal(
    (await f.post('/api/animal', { name: '小风', species: 'cat', color: '#00aaff' }, f.token)).status,
    200,
  )
  await rpc('tools/call', { name: 'zoo_appearance', arguments: { name: '小白' } })
  assert.equal((await (await f.get('/api/me', f.token)).json()).pet.name, '小白')
})

test('DCR and consent reject unregistered callbacks, altered targets, missing PKCE and repeated decisions', async (t) => {
  const f = await fixture(t)
  for (const uri of [
    'http://example.org:2345/callback',
    'http://127.0.0.1@evil.test:4545/callback',
    'http://127.0.0.1:99999/callback',
    'http://localhost:4567/callback?x=1',
    'http://localhost:1234/callback#ok',
    'http://localhost:4567/other',
    'http://localhost:4567/callback/../other',
  ]) {
    assert.equal((await f.post('/register', { ...registration, redirect_uris: [uri] })).status, 400)
  }
  assert.equal((await f.post('/register', { redirect_uris: ['http://localhost:5555/callback'] })).status, 201)
  for (const override of [
    { redirect_uri: callback + 'A' },
    { redirect_uri: callback.replace('43210', '43211') },
    { code_challenge_method: 'plain' },
    { code_challenge: '' },
    { scope: 'admin' },
    { resource: f.resource + '/other' },
    { state: '' },
  ]) {
    const invalid = await f.start(override)
    assert.equal(invalid.status, 400)
    assert.equal(invalid.headers.get('location'), null)
  }
  const request = await f.pending()
  assert.equal((await f.approve(request, true, null)).status, 401)
  assert.equal((await f.post('/api/approve', { request, allow: true, userId: 'other' }, f.token)).status, 400)
  const denied = new URL((await (await f.approve(request, false)).json()).redirect)
  assert.equal(denied.searchParams.get('error'), 'access_denied')
  assert.equal(denied.searchParams.get('code'), null)
  assert.equal((await f.approve(request)).status, 400)
})

test('Single-use S256 codes bind client, callback and resource. Refresh rotates and detects reuse', async (t) => {
  const f = await fixture(t)
  const current = await f.pending(),
    code = await f.code(current)
  const { client_id } = await (await f.post('/register', registration)).json()
  assert.equal((await f.approve(current)).status, 400)
  for (const extra of [
    { client_id },
    { code_verifier: 'x'.repeat(43) },
    { redirect_uri: callback + 'A' },
    { resource: f.base },
  ]) {
    assert.equal((await f.exchange(code, extra)).status, 400)
  }
  const [first, second] = await Promise.all([f.exchange(code), f.exchange(code)])
  assert.deepEqual([first.status, second.status].sort(), [200, 400])
  const tokens = await (first.ok ? first : second).json()
  for (const extra of [{ client_id }, { resource: f.base }, { scope: 'other' }])
    assert.equal((await f.refresh(tokens.refresh_token, extra)).status, 400)
  const next = await (await f.refresh(tokens.refresh_token)).json()
  assert.notEqual(next.refresh_token, tokens.refresh_token)
  assert.equal((await f.get('/mcp', tokens.access_token)).status, 401)
  assert.equal((await f.get('/mcp', next.access_token)).status, 405)
  assert.equal((await f.refresh(tokens.refresh_token)).status, 400)
  assert.equal((await f.get('/mcp', next.access_token)).status, 401)
  assert.equal((await f.refresh(next.refresh_token)).status, 400)
})

test('Disconnect, key rotation and revocation stop the right connection', async (t) => {
  const f = await fixture(t)
  const login = async () => (await f.exchange(await f.code())).json()
  const [first, next] = await Promise.all([login(), login()])
  assert.equal((await f.form({ client_id: f.client_id, token: first.refresh_token }, '/revoke')).status, 200)
  assert.equal((await f.get('/mcp', first.access_token)).status, 401)
  assert.equal((await f.get('/mcp', next.access_token)).status, 405)
  const { token } = await (await f.post('/api/session', {})).json()
  await f.post('/api/disconnect', {}, token)
  assert.equal((await f.get('/mcp', next.access_token)).status, 405)
  assert.equal((await f.post('/api/disconnect', {}, next.access_token)).status, 401)
  const unused = await f.code()
  assert.equal((await f.post('/api/disconnect', {}, f.token)).status, 200)
  assert.equal((await f.exchange(unused)).status, 400)
  assert.equal((await f.refresh(next.refresh_token)).status, 400)
  const last = await login()
  await f.post('/api/credential', { scope: 'mcp' }, f.token)
  assert.equal((await f.get('/mcp', last.access_token)).status, 401)
})

test('Pending consent, codes and hashed tokens persist across cold starts and expire independently', async (t) => {
  const f = await fixture(t, true)
  const request = await f.pending()
  f.restart()
  const code = await f.code(request)
  f.restart()
  const { access_token, refresh_token } = await (await f.exchange(code)).json()
  f.restart((db) => {
    const rows = JSON.stringify(db.prepare('SELECT * FROM oauth_grants').all())
    for (const key of [request, code, access_token, refresh_token, verifier])
      assert.equal(rows.includes(key), false)
  })
  assert.equal((await f.get('/mcp', access_token)).status, 405)
  const stale = await f.pending(),
    unused = await f.code()
  f.restart((db) =>
    db
      .prepare('UPDATE oauth_grants SET accessUntil=0,expires=CASE WHEN access IS NULL THEN 0 ELSE ? END')
      .run(Date.now() + 60_000),
  )
  assert.equal((await f.get('/mcp', access_token)).status, 401)
  assert.equal((await f.approve(stale)).status, 400)
  assert.equal((await f.exchange(unused)).status, 400)
  const next = await (await f.refresh(refresh_token)).json()
  assert.ok(next.expires_in > 0 && next.expires_in <= 60)
  assert.equal((await f.get('/mcp', next.access_token)).status, 405)
  f.restart((db) => db.exec('UPDATE oauth_grants SET expires=0'))
  assert.equal((await f.refresh(next.refresh_token)).status, 400)
})

test('An untouched legacy default becomes a reader without losing its existing credentials', async (t) => {
  const f = await fixture(t, true)
  const key = async (scope) => (await (await f.post('/api/credential', { scope }, f.token)).json()).token
  const mcp = await key('mcp'),
    hook = await key('hook')
  const { access_token, refresh_token } = await (await f.exchange(await f.code())).json()
  f.restart((db) => {
    db.exec(
      "DELETE FROM zoo_migrations; DELETE FROM follows; UPDATE users SET name='栗子',species='capybara',color='#ff5429'",
    )
  })
  const reader = await (await f.get('/api/me', f.token)).json()
  assert.deepEqual(reader.pet, { id: f.id })
  assert.equal(reader.hasAnimal, false)
  for (const key of [mcp, access_token]) assert.equal((await f.get('/mcp', key)).status, 405)
  assert.equal((await f.refresh(refresh_token)).status, 200)
  const post = { type: 'publish', eventId: 'test', url: 'https://example.org/' }
  assert.equal((await f.post('/webhook', post, hook)).status, 403)
  assert.equal(
    (await f.post('/api/animal', { name: 'Mint', species: 'cat', color: '#feaadd' }, f.token)).status,
    200,
  )
  assert.equal((await f.post('/webhook', post, hook)).status, 200)
  assert.equal((await f.get('/mcp', mcp)).status, 405)
})
