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
  const zoo = createZoo({ base, path: ':memory:', joinPlaza: true })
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

test('webhook requires a scoped bearer, forbids web and MCP keys, and revokes the old key on rotation', async (t) => {
  const { player, json } = await fixture(t)
  const a = await player()
  const mcp = await a.credential('mcp')
  const feed = { type: 'feed', eventId: 'hello' }
  for (const token of [null, 'invalid', a.token, mcp]) await json('/webhook', token, feed, 401)
  await json('/webhook', null, feed, 401, { Authorization: 'Basic abc' })
  await json('/api/me', a.hook, undefined, 401)
  await json('/api/credential', a.hook, { scope: 'mcp' }, 401)
  await json('/mcp', a.hook, {}, 401)
  await json('/api/live', a.hook, undefined, 401)
  assert.equal((await a.me()).pet.xp, 0)
  const replacement = await a.credential('hook')
  await a.push(feed, 401)
  assert.equal((await json('/webhook', replacement, feed)).gained, 1)
  assert.equal((await a.me()).pet.xp, 1)
})

test('webhook checks the browser Origin and accepts same-origin and non-browser clients', async (t) => {
  const { base, player, request } = await fixture(t)
  const a = await player()
  const feed = { type: 'feed', eventId: 'same-site' }
  for (const Origin of ['https://other.invalid', 'null', base.replace('http:', 'https:')]) {
    const response = await request('/webhook', a.hook, feed, { Origin })
    assert.equal(response.status, 403)
    assert.equal(response.headers.get('access-control-allow-origin'), null)
    await response.text()
  }
  assert.equal((await a.me()).pet.xp, 0)
  assert.equal((await a.push(feed, 200, { Origin: base })).gained, 1)
  assert.equal((await a.push({ type: 'feed', eventId: 'local-script' })).gained, 1)
})

test('webhook validates the body before writing, including size, media type, event ID and action fields', async (t) => {
  const { player, request } = await fixture(t)
  const a = await player()
  const feed = { type: 'feed', eventId: 'unclaimed' }
  await a.push(feed, 415, { 'Content-Type': 'text/plain' })
  for (const [bad, status] of [
    ['{"type":', 400],
    [{ ...feed, text: 'x'.repeat(25_000) }, 413],
  ]) {
    const response = await request('/webhook', a.hook, bad)
    assert.equal(response.status, status)
    assert.equal(typeof (await response.json()).error, 'string')
  }
  for (const body of [
    { type: 'feed' },
    { ...feed, eventId: '' },
    { ...feed, eventId: 'a'.repeat(81) },
    { ...feed, eventId: 45 },
    { ...feed, tokens: -1 },
    { ...feed, actor: 'another-user' },
    { ...feed, conversation: 'sample' },
    { ...feed, type: 'block' },
    { ...feed, type: 'visit' },
    { ...feed, type: 'wave' },
    { ...feed, type: 'share', target: 'a_missing' },
  ])
    await a.push(body, 400)
  assert.deepEqual((await a.me()).inbox, [])
  assert.equal((await a.push(feed)).gained, 1)
})

test('concurrent webhook retries count once across web actions while other users keep independent IDs', async (t) => {
  const { player } = await fixture(t)
  const a = await player(),
    b = await player()
  const feed = { type: 'feed', tokens: 1000, eventId: 'art-01:feed' }
  const results = await Promise.all(Array.from({ length: 6 }, () => a.push(feed)))
  assert.equal(results.filter((v) => v.duplicate).length, 5)
  assert.ok(results.every((v) => v.gained === 2))
  assert.equal((await a.post('push', feed)).duplicate, true)
  await a.push({ ...feed, tokens: 2 }, 409)
  assert.equal((await b.push(feed)).gained, 2)
  const { pet, inbox } = await a.me()
  assert.equal(pet.xp, 2)
  assert.equal(inbox.length, 1)
  assert.equal(inbox[0].type, 'feed')
  assert.ok(!('tokens' in inbox[0]))
  assert.equal((await a.push({ ...feed, tokens: 10_000, eventId: 'large' })).gained, 3)
  assert.equal((await a.push({ ...feed, eventId: 'capped' })).gained, 1)
  assert.equal((await a.push({ ...feed, eventId: 'full' })).gained, 0)
})

test('webhook visits, private shares, reciprocal waves and recall are scoped to the same animals', async (t) => {
  const { player } = await fixture(t)
  const host = await player(),
    guest = await player(),
    bystander = await player()
  const code = (await host.me()).inviteCode
  const visit = { type: 'visit', code, eventId: 'visit' }
  const share = {
    type: 'share',
    eventId: 'share',
    target: host.id,
    url: 'https://example.org/studio',
    title: '工作坊',
    category: 'news',
  }
  // Newly registered players initially share the plaza. Leave before testing isolation.
  await guest.push({ type: 'recall', eventId: 'leave-plaza' })
  await guest.push(share, 403)
  await host.post('access', { open: false })
  await guest.push(visit, 404)
  await host.post('access', { open: true })
  await guest.push(visit)
  assert.equal((await guest.push(visit)).duplicate, true)
  assert.equal((await host.park()).animals.filter((a) => a.id === guest.id).length, 1)
  await guest.push({ ...share, url: 'file:///local' }, 400)
  await guest.push(share, 403)
  await host.post('move', { code: 'me', x: 0.4, y: 0.4 })
  await guest.post('move', { code, x: 0.5, y: 0.4 })
  await host.post('talk', { code: 'me', target: guest.id, action: 'agree' })
  await guest.push(share, 403)
  await guest.post('talk', { code, target: host.id, action: 'agree' })
  await guest.push(share)
  assert.equal((await guest.push(share)).duplicate, true)
  await guest.push({ ...share, eventId: 'too-soon' }, 429)
  const links = (await host.me()).inbox.filter((e) => e.type === 'share')
  assert.equal(links.length, 1)
  assert.equal(links[0].from, guest.id)
  assert.equal(links[0].link.url, share.url)
  assert.equal(links[0].link.category, 'news')
  assert.ok(!JSON.stringify(await bystander.me()).includes(share.url))
  assert.ok(!JSON.stringify(await host.park()).includes(share.url))
  const hello = { type: 'wave', eventId: 'hello', target: host.id }
  assert.equal((await guest.push(hello)).duet, false)
  assert.equal((await host.push({ ...hello, target: guest.id })).duet, true)
  assert.equal((await host.me()).inbox[0].type, 'duet')
  await guest.push({ type: 'recall', eventId: 'leave-home' })
  assert.equal((await guest.me()).away, 0)
  assert.equal(
    (await host.park()).animals.some((a) => a.id === guest.id),
    false,
  )
  await guest.push({ ...hello, eventId: 'new-hello' }, 403)
  assert.equal((await guest.push(visit)).duplicate, true)
  assert.equal((await guest.me()).away, 0)
})

test('blocking in the web UI removes visits and prevents webhook visits, waves and shares in both directions', async (t) => {
  const { player } = await fixture(t)
  const a = await player(),
    b = await player()
  const code = (await a.me()).inviteCode
  await b.push({ type: 'visit', code, eventId: 'first' })
  await a.post('block', { target: b.id, blocked: true })
  assert.equal(
    (await a.park()).animals.some((p) => p.id === b.id),
    false,
  )
  for (const [sender, recipient] of [
    [a, b],
    [b, a],
  ]) {
    const target = recipient.id
    await sender.push({ type: 'visit', code: (await recipient.me()).inviteCode, eventId: 'v' }, 404)
    await sender.push({ type: 'wave', target, eventId: 'w' }, 403)
    await sender.push({ type: 'share', target, url: 'https://example.org', eventId: 's' }, 403)
    await sender.push({ type: 'gift', target, eventId: 'g' }, 403)
  }
  await a.post('block', { target: b.id, blocked: false })
  await b.push({ type: 'visit', code, eventId: 'v' })
  assert.equal(
    (await a.park()).animals.some((p) => p.id === b.id),
    true,
  )
})

test('a webhook gift carries a frozen appearance, requiring the recipient to collect it explicitly', async (t) => {
  const { player, request, json } = await fixture(t)
  const sender = await player(),
    recipient = await player(),
    observer = await player()
  const { pet } = await sender.me()
  const gift = { type: 'gift', target: recipient.id, eventId: 'for-a-friend' }
  const plaza = await json('/api/park?code=plaza', sender.token)
  const demo = plaza.animals.find((a) => a.kind === 'demo')
  await sender.push({ ...gift, target: demo.id }, 400)
  await sender.push({ ...gift, code: 'untrusted' }, 400)
  await sender.push(gift)
  assert.equal((await sender.push(gift)).duplicate, true)
  await sender.post('pet', { name: '换了名字' })
  const received = (await recipient.me()).inbox.filter((e) => e.type === 'gift')
  assert.equal(received.length, 1)
  const [item] = received
  assert.deepEqual(item.gift, { name: pet.name, color: pet.color, species: pet.species, level: pet.level })
  assert.equal(item.collected, false)
  assert.equal((await recipient.park()).animals.length, 1)
  const path = '/api/sketch.js?event=' + item.id
  await json(path, observer.token, undefined, 404)
  const response = await request(path, recipient.token)
  assert.equal(response.status, 200)
  const firstLine = (await response.text()).split('\n')[0]
  assert.equal(firstLine, '// ZOO/1 ' + JSON.stringify([item.gift]))
  const collect = { event: item.id }
  await json('/api/collect', sender.token, collect, 404)
  await json('/api/collect', observer.token, collect, 404)
  await json('/api/collect', recipient.hook, collect, 401)
  await recipient.post('collect', collect)
  await json('/api/collect', recipient.token, collect, 409)
  assert.equal((await recipient.me()).inbox[0].collected, true)
  const saved = (await recipient.park()).animals.filter((p) => p.kind === 'souvenir')
  assert.equal(saved.length, 1)
  assert.equal(saved[0].name, pet.name)
})

test('feeds refresh on GET without an open stream or private inbox data', async (t) => {
  const { json, player, request } = await fixture(t)
  const host = await player(),
    guest = await player()
  await json('/api/live', host.token, undefined, 404)
  await guest.post('subscribe', { target: host.id, mode: 'follow' })
  assert.equal((await json('/api/library', guest.token)).posts.length, 0)
  const post = { type: 'publish', eventId: 'new-1', url: 'https://example.org/zoo?x=1&y=2', title: 'P5 & Zoo' }
  await host.push(post)
  assert.equal((await host.push(post)).duplicate, true)
  const reader = await json('/api/library', guest.token)
  assert.equal(reader.posts.length, 1)
  assert.equal(reader.posts[0].url, post.url)
  const rss = await request('/feed/' + host.id + '.xml')
  assert.match(rss.headers.get('content-type'), /^application\/rss\+xml/)
  const text = await rss.text()
  assert.ok(text.includes('P5 &amp; Zoo') && text.includes('x=1&amp;y=2'))
  assert.ok(!text.includes((await host.me()).inviteCode))
})
