import { createHash } from 'node:crypto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { BlobPreconditionFailedError } from '@vercel/blob'
import { createSnapshotHandler } from '../src/snapshot.js'

const env = { VERCEL: '1', BLOB_READ_WRITE_TOKEN: 'test-only' }
const host = 'zoo-abc123.vercel.app'

function storage() {
  return {
    reads: [],
    heads: [],
    writes: [],
    async get(path, options) {
      this.reads.push({ path, ...options })
      if (!this.bytes) return null
      return {
        statusCode: 200,
        stream: new Blob([this.bytes]).stream(),
        blob: { etag: this.weak ? 'W/' + this.etag : this.etag, size: this.bytes.length },
      }
    },
    async head(path, options) {
      this.heads.push({ path, ...options })
      return { etag: this.etag, size: this.bytes.length }
    },
    async put(path, bytes, options) {
      this.writes.push({ path, ...options })
      if (this.bytes && !options.allowOverwrite) throw new Error('Blob already exists')
      if (this.conflict || options.ifMatch !== this.etag) throw new BlobPreconditionFailedError()
      if (this.fail) throw new Error('private token must not leak')
      this.bytes = bytes
      this.etag = '"rev-' + this.writes.length + '"'
    },
  }
}

// No listening port, credentials or external services. Exercise the same entry
// point with both pre-parsed Vercel bodies and Node streams.
function client(store, config = env) {
  const handler = createSnapshotHandler(store, config)
  return async (url, body, token, headers = {}) => {
    const request = body instanceof Readable ? body : { body }
    Object.assign(request, {
      url,
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        host,
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        ...(token && { authorization: 'Bearer ' + token }),
        ...headers,
      },
      socket: { remoteAddress: '127.0.0.1' },
    })
    const output = {
      headers: {},
      setHeader(k, v) {
        this.headers[k.toLowerCase()] = v
      },
      end(data) {
        this.body = String(data)
      },
    }
    await handler(request, output)
    return {
      status: output.statusCode,
      headers: output.headers,
      body: output.body,
      json: output.headers['content-type']?.includes('json') && output.body ? JSON.parse(output.body) : null,
    }
  }
}

test('health needs no storage, all data needs Blob, and host and origin are checked first', async () => {
  const db = storage(),
    call = client(db, {})
  assert.equal((await call('/health')).status, 200)
  assert.equal((await call('/api/session', {})).status, 503)
  assert.equal((await call('/catalog.json')).status, 503)
  assert.equal((await call('/health', undefined, null, { host: host + '.attacker.invalid' })).status, 403)
  assert.equal((await call('/health', undefined, null, { origin: 'https://different.vercel.app' })).status, 403)
  const custom = client(db, { ...env, ZOO_ORIGIN: 'https://my-zoo.example.com' })
  assert.equal((await custom('/health')).status, 403)
  assert.equal((await custom('/health', undefined, null, { host: 'my-zoo.example.com' })).status, 200)
  assert.equal(db.reads.length, 0)
})

test('private, uncached snapshots persist across instances, including JSON webhook retries and SDK calls', async () => {
  const db = storage(),
    call = client(db)
  assert.equal((await call('/catalog.json')).status, 200)
  assert.equal(db.writes.length, 0)
  const session = await call('/api/session', Readable.from(['{', '}']))
  assert.equal(session.status, 201)
  const { id, token } = session.json
  assert.equal((await call('/api/animal', { name: '风', species: 'cat', color: '#00aaff' }, token)).status, 200)
  const hook = (await call('/api/credential', { scope: 'hook' }, token)).json.token
  const mcp = (await call('/api/credential', { scope: 'mcp' }, token)).json.token
  const event = { type: 'publish', url: 'https://example.org/', eventId: 'test.1' }
  assert.equal((await call('/webhook', event, hook)).status, 200)
  assert.equal((await call('/webhook', event, hook)).json.duplicate, true)
  assert.equal((await call('/webhook', event, mcp)).status, 401)
  const rpc = (method, params) => call('/mcp/' + id, { jsonrpc: '2.0', id: 1, method, params }, mcp)
  assert.equal((await rpc('tools/list', {})).json.result.tools.length > 0, true)
  const bad = await rpc('tools/call', { name: 'zoo_appearance', arguments: { name: '!' } })
  assert.ok(bad.json.result?.isError || bad.json.error)
  assert.equal(db.writes.length, 5)
  const reply = await rpc('tools/call', { name: 'zoo_appearance', arguments: { name: 'Mochi' } })
  assert.equal(reply.json.result.structuredContent.name, 'Mochi')
  const read = await client(db)('/api/me', undefined, token)
  assert.equal(read.json.pet.name, 'Mochi')
  assert.equal((await call('/feed/' + id + '.json')).json.posts.length, 1)
  assert.equal(db.writes.length, 6)
  assert.equal(db.heads.length, 0)
  assert.equal(db.writes[0].allowOverwrite, false)
  for (const [index, write] of db.writes.entries()) {
    assert.equal(write.access, 'private')
    assert.equal(write.path, 'zoo/state.sqlite')
    assert.equal(write.addRandomSuffix, false)
    if (index) assert.equal(write.ifMatch, '"rev-' + index + '"')
  }
  for (const read of db.reads) {
    assert.equal(read.access, 'private')
    assert.equal(read.useCache, false)
    assert.equal(read.path, 'zoo/state.sqlite')
  }
})

test('weak private GET validators use the matching quoted Blob API ETag only for writes', async () => {
  const db = storage()
  db.weak = true
  const call = client(db)
  const first = await call('/api/session', {})
  assert.equal(first.status, 201)
  assert.equal((await call('/api/me', undefined, first.json.token)).status, 200)
  assert.equal((await call('/catalog.json')).status, 200)
  assert.equal((await call('/api/animal', { name: '!' }, first.json.token)).status, 400)
  assert.equal(db.heads.length, 0)
  const registration = await call('/register', {
    redirect_uris: ['http://127.0.0.1:5000/callback'],
    token_endpoint_auth_method: 'none',
  })
  assert.equal(registration.status, 201)
  assert.equal((await call('/api/session', {})).status, 201)
  assert.deepEqual(
    db.writes.map((write) => write.ifMatch),
    [undefined, '"rev-1"', '"rev-2"'],
  )
  assert.deepEqual(db.heads, Array(2).fill({ path: 'zoo/state.sqlite', token: env.BLOB_READ_WRITE_TOKEN }))
})

test('a write between weak GET and head forces a replay, never replacing a newer snapshot with stale data', async () => {
  const db = storage()
  db.weak = true
  const call = client(db)
  const first = await call('/api/session', {})
  const head = db.head
  let concurrent
  db.head = async (...args) => {
    db.head = head
    concurrent = await client(db)(
      '/api/animal',
      { name: 'Cloud', species: 'cat', color: '#00aaff' },
      first.json.token,
    )
    return head.call(db, ...args)
  }
  const second = await call('/api/session', {})
  assert.equal(concurrent.status, 200)
  assert.equal(second.status, 201)
  assert.equal((await call('/api/me', undefined, first.json.token)).json.pet.name, 'Cloud')
  assert.equal((await call('/api/me', undefined, second.json.token)).json.pet.id, second.json.id)
  assert.deepEqual(
    db.writes.map((write) => write.ifMatch),
    [undefined, '"rev-1"', '"rev-2"'],
  )
})

test('no blind overwrite when the metadata API cannot confirm a weak validator', async () => {
  const db = storage()
  db.weak = true
  const call = client(db)
  await call('/api/session', {})
  db.head = async () => ({ etag: '"other"', size: db.bytes.length })
  assert.equal((await call('/api/session', {})).status, 409)
  db.head = async () => ({ etag: 'W/' + db.etag, size: db.bytes.length })
  assert.equal((await call('/api/session', {})).status, 503)
  assert.equal(db.writes.length, 1)
})

test('concurrent first registrations and subsequent writes replay on the latest revision', async () => {
  const db = storage()
  const [a, b] = await Promise.all([client(db)('/api/session', {}), client(db)('/api/session', {})])
  assert.equal(a.status, 201)
  assert.equal(b.status, 201)
  assert.notEqual(a.json.id, b.json.id)
  const results = await Promise.all(
    [a, b].map((player) =>
      client(db)('/api/animal', { name: 'Cloud', species: 'cat', color: '#00aaff' }, player.json.token),
    ),
  )
  assert.deepEqual(
    results.map((v) => v.status),
    [200, 200],
  )
  for (const user of [a, b]) {
    const read = await client(db)('/api/me', undefined, user.json.token)
    assert.equal(read.json.pet.id, user.json.id)
    assert.equal(read.json.pet.name, 'Cloud')
  }
  assert.ok(db.writes.length > 4)
})

test('conditional conflicts stop at three attempts, ambiguous failures never expose credentials or retry', async () => {
  const db = storage(),
    call = client(db)
  await call('/api/session', {})
  db.conflict = true
  const busy = await call('/api/session', {})
  assert.equal(busy.status, 409)
  assert.ok(busy.headers['retry-after'])
  assert.equal(db.writes.length, 4)
  db.conflict = false
  db.fail = true
  const failed = await call('/api/session', {})
  assert.equal(failed.status, 503)
  assert.doesNotMatch(failed.body, /zoo_web|private token/)
  assert.equal(db.writes.length, 5)
  db.etag = ''
  assert.equal((await call('/api/session', {})).status, 503)
  db.etag = 'rev'
  db.bytes = Buffer.from('damaged')
  assert.equal((await call('/api/session', {})).status, 503)
  assert.equal(db.writes.length, 5)
})

test('malformed or oversized JSON does not write, registration limits share warm state only per Vercel IP', async () => {
  const db = storage(),
    call = client(db)
  assert.equal((await call('/api/session', '{')).status, 400)
  assert.equal((await call('/api/session', { a: 'x'.repeat(24576) })).status, 413)
  assert.equal(db.writes.length, 0)
  const ip = { 'x-vercel-forwarded-for': '192.0.2.10' }
  for (let i = 0; i < 30; i++) assert.equal((await call('/api/session/', '{', null, ip)).status, 400)
  assert.equal((await call('/register', {}, null, { ...ip, 'x-forwarded-for': '192.0.2.20' })).status, 429)
  assert.equal((await call('/api/session', {}, null, { 'x-vercel-forwarded-for': '192.0.2.11' })).status, 201)
})

test('OAuth pending consent, redirects, form submissions and replay revocation survive separate invocations', async () => {
  const db = storage()
  const call = (...args) => client(db)(...args)
  const form = { 'content-type': 'application/x-www-form-urlencoded' }
  const metadata = await call('/.well-known/oauth-protected-resource/mcp')
  assert.equal(metadata.json.resource, 'https://' + host + '/mcp')
  assert.equal(db.writes.length, 0)
  const session = await call('/api/session', {})
  const redirect_uri = 'http://127.0.0.1:5000/callback'
  const registration = await call('/register', {
    redirect_uris: [redirect_uri],
    token_endpoint_auth_method: 'none',
  })
  assert.equal(registration.status, 201)
  const client_id = registration.json.client_id
  const code_verifier = 'v'.repeat(43)
  const query = new URLSearchParams({
    client_id,
    redirect_uri,
    response_type: 'code',
    state: 'state-a',
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(code_verifier).digest('base64url'),
  })
  const auth = await call('/authorize?' + query)
  assert.equal(auth.status, 302)
  assert.match(auth.headers.location, /^\/#authorize=/)
  const request = auth.headers.location.split('=')[1]
  const approved = await call('/api/approve', { request, allow: true }, session.json.token)
  assert.equal(approved.status, 200)
  const code = new URL(approved.json.redirect).searchParams.get('code')
  const exchange = await call(
    '/token',
    { grant_type: 'authorization_code', code, code_verifier, client_id, redirect_uri },
    null,
    form,
  )
  assert.equal(exchange.status, 200)
  const refresh = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id,
    refresh_token: exchange.json.refresh_token,
  })
  const rotated = await call('/token', refresh.toString(), null, form)
  assert.equal(rotated.status, 200)
  const list = () => call('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' }, rotated.json.access_token)
  assert.equal((await list()).status, 200)
  const replay = await call('/token', refresh.toString(), null, form)
  assert.equal(replay.status, 400)
  assert.equal(replay.json.error, 'invalid_grant')
  assert.equal((await list()).status, 401)
})

test('public Capi MCP neither depends on Blob nor creates an account', async () => {
  const db = storage()
  const call = client(db, {})
  const get = await call('/mcp/capi', undefined, null, { accept: 'application/json' })
  assert.equal(get.status, 200)
  assert.equal(get.json.mcp, 'https://' + host + '/mcp/capi')
  const rpc = (name) =>
    call('/mcp/capi', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: {} } })
  assert.deepEqual((await rpc('capi_subscription')).json.result.structuredContent, get.json)
  assert.equal((await rpc('zoo_appearance')).json.result.isError, true)
  assert.equal(db.reads.length + db.writes.length, 0)
})
