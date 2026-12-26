import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPair, SignJWT } from 'jose'
import { guestCard } from '../src/guest.js'
import { createInbox, privateStorage } from '../src/inbox.js'
import { authenticateWorker, reviewEndpoint } from '../src/review.js'

function memory() {
  let record = null
  return {
    async read() {
      return structuredClone(record)
    },
    async save(state, etag) {
      if (record?.etag !== etag) return false
      record = { state: structuredClone(state), etag: (etag || 0) + 1 }
      return true
    },
  }
}
const card = (name = 'Halo') =>
  guestCard({ author: { name: 'Ink' }, animal: { name, species: 'fox', color: '#121212' } })

test('concurrent guest requests, retries and acknowledgments never lose or duplicate a card', async () => {
  const db = memory(),
    a = createInbox(db),
    b = createInbox(db)
  const first = card(),
    second = card('Echo')
  const address = '192.0.2.10'
  const [one, two, retry] = await Promise.all([
    a.submit(first, address),
    b.submit(second, address),
    b.submit(first, address),
  ])
  assert.deepEqual(one, retry)
  assert.equal(one.state, 'queued')
  assert.ok(decodeURIComponent(one.reviewUrl).includes('head:zoo/submit-' + first.author.handle))
  assert.equal(two.state, 'queued')
  assert.deepEqual(await a.next(), first)
  assert.equal(await b.ack(second.author.handle, 5), false)
  const [ack] = await Promise.all([b.ack(first.author.handle, 6), a.submit(card('Tide'), address)])
  assert.equal(ack, true)
  assert.deepEqual(await b.next(), second)
  assert.equal(await a.ack(first.author.handle, 6), true)
  assert.equal(await a.ack(first.author.handle, 7), false)
  assert.deepEqual(await b.submit(first, address), {
    state: 'review',
    handle: first.author.handle,
    reviewUrl: 'https://github.com/Privoce/zoo/pull/6',
  })
  const record = await db.read()
  assert.deepEqual(
    record.state.pending.map((c) => c.animal.name),
    ['Echo', 'Tide'],
  )
  assert.ok(!JSON.stringify(record).includes(address))
  assert.ok(!JSON.stringify(record).includes('Halo'))
})

test('rate limits only charge new submissions, and storage failures do not return receipts', async () => {
  let time = 0
  const db = memory(),
    inbox = createInbox(db, () => time)
  for (let i = 0; i < 4; i++) assert.equal((await inbox.submit(card('One' + i), 'net')).state, 'queued')
  assert.equal((await inbox.submit(card('One0'), 'net')).state, 'queued')
  assert.equal((await inbox.submit(card('Five'), 'net')).state, 'limited')
  time += 900000
  assert.equal((await inbox.submit(card('Five'), 'net')).state, 'queued')
  for (let i = 5; i < 40; i++) assert.equal((await inbox.submit(card('Two' + i), 'net' + i)).state, 'queued')
  assert.equal((await inbox.submit(card('Limit'), 'new')).state, 'limited')
  await inbox.ack(card('One0').author.handle, 99)
  assert.equal((await inbox.submit(card('Limit'), 'new')).state, 'limited')
  time += 86400000
  assert.equal((await inbox.submit(card('Limit'), 'new')).state, 'queued')
  assert.equal((await inbox.submit(card('Full'), 'new')).state, 'limited')
  const unavailable = createInbox({
    async read() {
      return null
    },
    async save() {
      return false
    },
  })
  await assert.rejects(unavailable.submit(card(), 'net'), /Busy/)
})

test('the worker endpoint validates GitHub identity, workflow, main branch, event and audience before reading', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256')
  const audience = 'https://zoo-mcp-library.vercel.app/api/review'
  const claims = {
    iss: 'https://token.actions.githubusercontent.com',
    aud: audience,
    sub: 'repo:Privoce/zoo:ref:refs/heads/main',
    ref: 'refs/heads/main',
    repository: 'Privoce/zoo',
    repository_id: '1512967698',
    repository_owner_id: '67356158',
    workflow_ref: 'Privoce/zoo/.github/workflows/submissions.yml@refs/heads/main',
    event_name: 'schedule',
  }
  const sign = (changes) =>
    new SignJWT({ ...claims, ...changes })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey)
  const inbox = createInbox(memory())
  await inbox.submit(card(), 'source')
  const handler = reviewEndpoint(inbox, (token) => authenticateWorker(token, publicKey))
  async function request(token, body = { action: 'next' }, method = 'POST') {
    const res = {
      setHeader(key, value) {
        assert.equal(key, 'Cache-Control')
        assert.match(value, /no-store/)
      },
      status(code) {
        this.code = code
        return this
      },
      end() {
        return this
      },
      json(value) {
        this.payload = value
        return this
      },
    }
    return handler({ method, headers: { authorization: 'Bearer ' + token }, body }, res)
  }
  assert.equal((await request('missing')).code, 403)
  for (const bad of [
    { iss: 'other' },
    { aud: 'other' },
    { event_name: 'pull_request' },
    { repository_id: '12' },
    { repository_owner_id: '34' },
    { repository: 'Fork/zoo' },
    { ref: 'refs/heads/test' },
    { workflow_ref: 'another' },
    { job_workflow_ref: 'untrusted' },
  ]) {
    const res = await request(await sign(bad))
    assert.equal(res.code, 403)
    assert.equal(res.payload, undefined)
  }
  const valid = await sign({ event_name: 'workflow_dispatch' })
  assert.equal((await request(valid, undefined, 'GET')).code, 405)
  assert.deepEqual((await request(valid)).payload, { card: card() })
  assert.equal((await request(valid, { action: 'ack', handle: 'suhan1996', number: 1 })).code, 400)
  assert.equal((await request(valid, { action: 'ack', handle: card('Blue').author.handle, number: 1 })).code, 409)
  assert.deepEqual((await request(valid, { action: 'ack', handle: card().author.handle, number: 1 })).payload, {
    ok: true,
  })
  assert.deepEqual((await request(await sign({}))).payload, { card: null })
})

test('a large sketch is acknowledged using the stored bytes’ strong ETag, even behind compression', async () => {
  let text = null,
    rev = 0
  const store = privateStorage({
    async get(key, options) {
      assert.equal(options.access, 'private')
      assert.equal(options.useCache, false)
      if (!text) return null
      const weak = text.length > 1024 && options.headers?.['accept-encoding'] !== 'identity'
      return {
        statusCode: 200,
        blob: { etag: (weak ? 'W/' : '') + '"' + rev + '"' },
        stream: new Response(text).body,
      }
    },
    async put(key, value, options) {
      assert.equal(options.access, 'private')
      if (text) assert.equal(options.ifMatch, '"' + rev + '"')
      else assert.equal(options.allowOverwrite, false)
      text = value
      rev++
    },
  })
  const inbox = createInbox(store)
  const big = guestCard({
    author: { name: 'River' },
    animal: {
      ...card().animal,
      sketch: 'function drawAnimal(p,z) { /*' + 'ink '.repeat(560) + '*/ p.circle(0,0,40) }',
    },
  })
  assert.equal((await inbox.submit(big, 'client')).state, 'queued')
  assert.equal(await inbox.ack(big.author.handle, 2), true)
  assert.equal(await inbox.next(), null)
  assert.equal((await inbox.submit(big, 'client')).reviewUrl, 'https://github.com/Privoce/zoo/pull/2')
})
