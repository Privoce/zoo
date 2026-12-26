import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { createZoo } from '../src/server.js'

// Bind before constructing the app so its Host/Origin policy uses the actual port.
async function fixture(t) {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port
  const zoo = createZoo({ base, path: ':memory:' })
  server.on('request', zoo.app)
  t.after(async () => {
    zoo.close()
    await new Promise((resolve) => {
      server.close(resolve)
      server.closeAllConnections()
    })
  })

  function request(path, token, body, headers = {}) {
    return fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    })
  }

  async function json(path, token, body, status = 200, headers) {
    const response = await request(path, token, body, headers)
    assert.equal(response.status, status, path + ' returned ' + response.status)
    assert.match(response.headers.get('content-type') || '', /^application\/json/)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    if (status === 401) assert.match(response.headers.get('www-authenticate'), /^Bearer/)
    const value = await response.json()
    if (status >= 400) assert.equal(typeof value.error, 'string')
    return value
  }

  async function player() {
    const { id, token } = await json('/api/session', null, {}, 201)
    await json('/api/animal', token, { name: '风', species: 'cat', color: '#00aaff' })
    const credential = async (scope) => (await json('/api/credential', token, { scope })).token
    const hook = await credential('hook')
    return {
      id,
      token,
      hook,
      credential,
      push: (body, status, headers) => json('/webhook', hook, body, status, headers),
      me: () => json('/api/me', token),
      park: () => json('/api/park', token),
      post: (action, body) => json('/api/' + action, token, body),
    }
  }
  return { base, player, request, json }
}

const event = {
  type: 'publish',
  url: 'https://example.org/hello',
  title: '你好',
  category: 'web',
  eventId: 'one',
}

test('webhook publishes only for its scoped owner and rotated keys stop immediately', async (t) => {
  const { player, json } = await fixture(t)
  const a = await player(),
    b = await player()
  const mcp = await a.credential('mcp')
  for (const token of [null, 'invalid', a.token, mcp]) await json('/webhook', token, event, 401)
  await json('/webhook', null, event, 401, { Authorization: 'Basic abc' })
  for (const path of ['/api/me', '/api/library', '/api/park']) await json(path, a.hook, undefined, 401)
  for (const path of ['/api/space', '/api/pet', '/api/credential', '/api/disconnect', '/mcp'])
    await json(path, a.hook, {}, 401)
  const replacement = await a.credential('hook')
  await a.push(event, 401)
  const post = await json('/webhook', replacement, event)
  const feed = await json('/feed/' + a.id + '.json')
  assert.equal(feed.author.id, a.id)
  assert.equal(feed.posts[0].id, post.id)
  assert.equal(feed.posts[0].title, event.title)
  await json('/feed/' + b.id + '.json', undefined, undefined, 404)
})

test('only same-origin browser actions or authenticated scripts may publish', async (t) => {
  const { base, player, request } = await fixture(t)
  const a = await player()
  for (const Origin of ['https://other.invalid', 'null', base.replace('http:', 'https:')]) {
    const response = await request('/webhook', a.hook, event, { Origin })
    assert.equal(response.status, 403)
    assert.equal(response.headers.get('access-control-allow-origin'), null)
    await response.text()
  }
  assert.ok((await a.push(event, 200, { Origin: base })).id)
  assert.ok((await a.push({ ...event, eventId: 'local-script' })).id)
})

test('legacy private share payloads are never turned into public links', async (t) => {
  const { player, json, request } = await fixture(t)
  const a = await player()
  for (const [body, status, headers] of [
    ['{"type":', 400],
    [{ ...event, title: 'x'.repeat(25000) }, 413],
    [event, 415, { 'Content-Type': 'text/plain' }],
  ]) {
    const response = await request('/webhook', a.hook, body, headers)
    assert.equal(response.status, status)
  }
  for (const body of [
    { type: 'publish', url: event.url },
    { ...event, eventId: '' },
    { ...event, eventId: 'a'.repeat(81) },
    { ...event, eventId: 45 },
    { ...event, actor: a.id },
    { ...event, target: a.id },
    { ...event, conversation: 'sample' },
    { ...event, url: 'javascript:alert(1)' },
    { ...event, url: 'https://name:pass@example.org/' },
    { ...event, type: 'share', target: a.id },
    ...['feed', 'visit', 'wave', 'recall', 'share', 'gift', 'block'].map((type) => ({ ...event, type })),
  ])
    await a.push(body, 400)
  assert.equal((await json('/catalog.json')).animals.length, 0)
  for (const path of ['push', 'receive', 'access', 'rotate', 'collect', 'hide'])
    await json('/api/' + path, a.token, {}, 404)
  await json('/api/sketch.js?event=1', a.token, undefined, 400)
  const me = await a.me()
  assert.deepEqual(Object.keys(me).sort(), ['blocked', 'hasAnimal', 'hasHook', 'hasMcp', 'joined', 'pet'])
  assert.deepEqual(Object.keys(me.pet).sort(), ['color', 'id', 'name', 'species'])
})

test('webhook retries share idempotency with the web and stay independent across users', async (t) => {
  const { player, json, request } = await fixture(t)
  const a = await player(),
    b = await player()
  const results = await Promise.all(Array.from({ length: 6 }, () => a.push(event)))
  assert.equal(results.filter((v) => v.duplicate).length, 5)
  assert.ok(results.every((v) => v.id === results[0].id))
  const { type, ...body } = event
  assert.equal((await a.post('publish', body)).duplicate, true)
  await a.push({ ...event, title: 'changed' }, 409)
  assert.notEqual((await b.push(event)).id, results[0].id)
  assert.equal((await json('/feed/' + a.id + '.json')).posts.length, 1)
  const xml = await (await request('/feed/' + a.id + '.xml')).text()
  assert.ok(xml.includes(event.url))
  assert.doesNotMatch(xml, /zoo_(web|mcp|hook)_|level=|xp=/)
})

test('joining Talk is explicit, authenticated, separate from home and reversible', async (t) => {
  const { player, json } = await fixture(t)
  const a = await player(),
    b = await player()
  const plaza = (p) => json('/api/sync?code=plaza', p.token)
  const join = (p, joined) => p.post('space', { joined })
  assert.deepEqual((await plaza(a)).park.animals, [])
  await join(a, true)
  assert.deepEqual((await plaza(b)).park.animals, [])
  assert.equal((await plaza(a)).park.animals.length, 1)
  await join(b, true)
  assert.equal((await plaza(a)).park.animals.length, 2)
  for (const p of [a, b]) {
    assert.equal((await p.park()).animals.length, 2)
    await p.post('move', { code: 'plaza', x: 0.5, y: 0.5 })
  }
  await a.post('talk', { code: 'plaza', action: 'agree', target: b.id })
  await b.post('talk', { code: 'plaza', action: 'agree', target: a.id })
  await a.post('talk', { code: 'plaza', action: 'send', target: b.id, text: 'private' })
  assert.equal((await plaza(b)).park.nearby[0].messages[0].text, 'private')
  assert.equal((await b.park()).nearby.length, 0)
  await join(a, false)
  assert.deepEqual((await plaza(b)).park.nearby, [])
  assert.equal((await a.me()).joined, false)
})

test('A new viewer only receives Capi as a subscription and cannot publish as the creator', async (t) => {
  const { json, request } = await fixture(t)
  const { id, token } = await json('/api/session', null, {}, 201)
  const target = 'creator_suhan1996'
  const sync = await json('/api/sync?code=me', token)
  assert.equal(sync.me.hasAnimal, false)
  assert.deepEqual(sync.me.pet, { id })
  assert.equal(sync.park.animals.length, 1)
  assert.equal(sync.park.animals[0].mine, false)
  assert.equal(sync.park.animals[0].id, target)
  assert.equal(sync.park.animals[0].author.name, 'Han Su')
  await json('/api/ability', token, undefined, 403)
  await json('/api/ability?target=' + target, token)
  await json('/api/sketch.js', token, undefined, 403)
  const copy = await request('/api/sketch.js?target=' + target, token)
  assert.equal(copy.status, 200)
  assert.match(await copy.text(), /^\/\/ ZOO\/1 .*Capi/)
  for (const [path, body] of [
    ['pet', { name: '新名' }],
    ['publish', { url: event.url }],
    ['space', { joined: true }],
    ['listing', { listed: true }],
    ['ability', { reset: true }],
  ]) {
    await json('/api/' + path, token, body, 403)
  }
  const hook = (await json('/api/credential', token, { scope: 'hook' })).token
  await json('/webhook', hook, event, 403)
  const animal = { name: '小猫', color: '#ffccaa', species: 'cat' }
  await json('/api/animal', token, { ...animal, name: 'Capi' }, 403)
  assert.deepEqual(await json('/api/animal', token, animal), { id, ...animal })
  await json('/api/animal', token, animal, 409)
  await json('/webhook', hook, event)
  assert.equal((await json('/feed/' + id + '.json')).author.name, '小猫')
  assert.equal((await json('/feed/' + target + '.json')).author.name, 'Capi')
})
