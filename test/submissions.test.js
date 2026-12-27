import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runWorker } from '../scripts/submissions.mjs'
import { guestCard } from '../src/guest.js'
import { makeGuestPost, postID } from '../src/posts.js'

const env = {
  ACTIONS_ID_TOKEN_REQUEST_URL: 'https://issuer.example.org/test?version=1',
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'runner-secret',
  GITHUB_SHA: 'a'.repeat(40),
  GITHUB_TOKEN: 'repo-secret',
}
const inbox = 'https://zoo-mcp-library.vercel.app/api/review'
const repo = { full_name: 'Privoce/zoo' }
const baseTree = 'b'.repeat(40)
const tree = 'c'.repeat(40)
const head = 'd'.repeat(40)
const blob = 'e'.repeat(40)
const profile = (name = 'Kite') =>
  guestCard({
    author: { name: 'Artist', bio: 'Do not mention @others or echo this text in a PR title or body' },
    animal: { name, species: 'fox', color: '#123abc' },
  })

function published(t) {
  const dir = mkdtempSync(join(tmpdir(), 'zoo-submission-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const card = profile()
  const { handle } = card.author
  writeFileSync(join(dir, handle + '.json'), JSON.stringify(card))
  const link = makeGuestPost(handle, {
    url: 'https://example.org/private-review',
    title: 'Untrusted title @others',
    category: 'news',
  })
  return { dir, link }
}

// No HTTP traffic. Keep the queue and GitHub state across retries.
function scenario(cards = [profile()], creatorsDir) {
  const writes = []
  const receipts = []
  const state = { cards, writes, receipts, reads: 0, grants: 0, pauses: [], main: env.GITHUB_SHA }
  async function request(url, init) {
    const { method, headers, body, redirect } = init
    const payload = body && JSON.parse(body)
    const result = (value, status = 200) => Response.json(value, { status })
    assert.equal(redirect, 'error')
    if (String(url).startsWith('https://issuer.example.org/')) {
      assert.equal(method, 'GET')
      assert.equal(headers.authorization, 'Bearer runner-secret')
      assert.equal(url.searchParams.get('audience'), inbox)
      assert.equal(url.searchParams.get('version'), '1')
      return result({ value: 'review-secret-' + ++state.grants })
    }
    const card = cards[0]
    if (url === inbox) {
      assert.equal(headers.authorization, 'Bearer review-secret-' + state.grants)
      assert.equal(method, 'POST')
      if (payload.action === 'next') return result({ card: card ?? null })
    }
    const link = !card.author
    const handle = link ? postID(card) : card.author.handle
    const filename = (link ? 'animals/posts/' : 'animals/') + handle + '.json'
    const content = JSON.stringify(card, null, 2) + '\n'
    const branch = 'zoo/submit-' + handle
    if (url === inbox) {
      assert.deepEqual(payload, { action: 'ack', handle, number: 42 })
      if (state.ackLost) return result({}, 503)
      receipts.push(payload)
      cards.shift()
      state.pr = undefined
      state.ref = false
      return result({ ok: true })
    }
    const base = 'https://api.github.com/repos/Privoce/zoo'
    assert.ok(url.startsWith(base + '/'))
    assert.equal(headers.authorization, 'Bearer repo-secret')
    const path = url.slice(base.length)
    const review = {
      number: 42,
      user: { login: 'github-actions[bot]' },
      head: { repo, ref: branch, sha: head },
      base: { repo, ref: 'main' },
      ...state.pr,
    }
    const files = [{ status: 'added', filename, sha: blob }]
    if (method === 'GET') {
      state.reads++
      if (path.startsWith('/pulls?')) {
        const params = new URL(url).searchParams
        assert.equal(params.get('state'), 'all')
        assert.equal(params.get('head'), 'Privoce:' + branch)
        return result(state.pr ? [review] : [])
      }
      if (path === '/pulls/42/files') return result(files)
      if (path === '/commits/main') return result({ sha: state.main, commit: { tree: { sha: baseTree } } })
      if (path === '/git/ref/heads/' + branch)
        return state.ref ? result({ object: { sha: head } }) : result({}, 404)
      if (path === '/compare/' + state.main + '...' + head)
        return result({ ahead_by: 1, commits: [{ parents: [{}] }], files: state.changes || files })
      if (path === '/git/blobs/' + blob)
        return result({ encoding: 'base64', content: Buffer.from(state.tampered || content).toString('base64') })
    }
    assert.equal(method, 'POST')
    writes.push(path)
    if (path === '/git/trees') {
      assert.deepEqual(payload, {
        base_tree: baseTree,
        tree: [{ path: filename, mode: '100644', type: 'blob', content }],
      })
      return result({ sha: tree })
    }
    if (path === '/git/commits') {
      assert.deepEqual(payload.parents, [state.main])
      assert.equal(payload.tree, tree)
      if (link) assert.doesNotMatch(payload.message, /@others|example\.org|Untrusted title/)
      return result({ sha: head })
    }
    if (path === '/git/refs') {
      assert.deepEqual(payload, { ref: 'refs/heads/' + branch, sha: head })
      state.ref = true
      return result({})
    }
    assert.equal(path, '/pulls')
    assert.equal(payload.base, 'main')
    assert.equal(payload.head, branch)
    assert.doesNotMatch(JSON.stringify(payload), /@others/)
    if (link) {
      assert.ok(payload.title.includes(card.handle))
      assert.ok(payload.title.includes(handle))
      assert.ok(payload.body.includes(filename))
      assert.doesNotMatch(payload.title + payload.body, /example\.org|Untrusted title/)
    }
    if (state.prFailed) return result({}, 503)
    state.pr = { state: 'open' }
    return result(review)
  }
  const pause = (ms) => state.pauses.push(ms)
  const run = (probe = false, checkout, event = 'schedule') =>
    runWorker({
      env: { ...env, REVIEW_SHA: checkout, GITHUB_EVENT_NAME: event },
      request,
      pause,
      probe,
      creatorsDir,
    })
  return { state, run }
}

test('empty and pending probes use OIDC only, without reading GitHub or consuming a submission', async () => {
  assert.equal(await scenario([]).run(true), false)
  const { state, run } = scenario()
  assert.equal(await run(true), true)
  assert.equal(state.reads + state.writes.length + state.receipts.length, 0)
})

test('a guest becomes one new JSON file on a dedicated branch and a PR for human review', async () => {
  const { state, run } = scenario()
  assert.deepEqual(await run(), [42])
  assert.deepEqual(state.writes, ['/git/trees', '/git/commits', '/git/refs', '/pulls'])
  assert.equal(state.receipts.length, 1)
})

test('a link becomes one JSON addition with a dedicated branch, safe metadata and a link receipt', async (t) => {
  const { dir, link } = published(t)
  const { state, run } = scenario([link], dir)
  assert.deepEqual(await run(), [42])
  assert.deepEqual(state.writes, ['/git/trees', '/git/commits', '/git/refs', '/pulls'])
  assert.deepEqual(state.receipts, [{ action: 'ack', handle: postID(link), number: 42 }])
})

test('guest links cannot carry character changes, target a missing profile or overwrite a file', async (t) => {
  const { dir, link } = published(t)
  for (const card of [
    { ...link, author: profile().author },
    { ...link, animal: profile().animal },
    { ...link, handle: 'suhan1996' },
    { ...link, post: { ...link.post, url: 'file:///etc/passwd' } },
  ]) {
    const { run, state } = scenario([card], dir)
    await assert.rejects(run())
    assert.equal(state.reads + state.writes.length + state.receipts.length, 0)
  }
  const { title, category, url } = link.post
  const unknown = scenario([makeGuestPost(profile('Other').author.handle, { title, category, url })], dir)
  await assert.rejects(unknown.run())
  assert.equal(unknown.state.writes.length + unknown.state.receipts.length, 0)
  mkdirSync(join(dir, 'posts'))
  writeFileSync(join(dir, 'posts', postID(link) + '.json'), JSON.stringify(link))
  const existing = scenario([link], dir)
  await assert.rejects(existing.run())
  assert.equal(existing.state.writes.length + existing.state.receipts.length, 0)
  // A successful merge may already have landed before a missed receipt is retried.
  existing.state.pr = { state: 'closed', merged: true }
  existing.state.tampered = 'foreign'
  await assert.rejects(existing.run(), /contents/)
  assert.equal(existing.state.receipts.length, 0)
  existing.state.tampered = null
  assert.deepEqual(await existing.run(), [42])
  assert.equal(existing.state.writes.length, 0)
})

test('a resubmitted link reuses its original timestamp and never rewrites the branch', async (t) => {
  const { dir, link } = published(t)
  const { title, url, category } = link.post
  const original = makeGuestPost(link.handle, { title, url, category }, '2025-01-01T00:00:00.000Z')
  assert.equal(postID(original), postID(link))
  for (const prior of [
    { pr: { state: 'open' } },
    { pr: { state: 'closed', merged: true } },
    { pr: { state: 'closed', merged: false } },
    { ref: true },
  ]) {
    const { state, run } = scenario([link], dir)
    Object.assign(state, prior, { tampered: JSON.stringify(original, null, 2) + '\n' })
    assert.deepEqual(await run(), [42])
    assert.deepEqual(state.writes, prior.ref ? ['/pulls'] : [])
    assert.deepEqual(state.receipts, [{ action: 'ack', handle: postID(link), number: 42 }])
  }
})

test('a retry rejects invalid dates, changed links, extra fields and noncanonical bytes', async (t) => {
  const { dir, link } = published(t)
  const { title, url, category } = link.post
  const first = makeGuestPost(link.handle, { title, url, category }, '2025-01-01T00:00:00.000Z')
  const encode = (card) => JSON.stringify(card, null, 2) + '\n'
  for (const tampered of [
    encode({ ...first, post: { ...first.post, publishedAt: 'invalid' } }),
    encode(makeGuestPost(link.handle, { title: 'Different story', url, category })),
    encode({ ...first, extra: 'ignored' }),
    encode(first).replace('"title":', '"title": "hidden", "title":'),
    JSON.stringify(first),
    encode(first) + '\n',
  ]) {
    const { state, run } = scenario([link], dir)
    Object.assign(state, { pr: { state: 'closed' }, tampered })
    await assert.rejects(run(), /contents/)
    assert.equal(state.writes.length + state.receipts.length, 0)
  }
  const { state, run } = scenario()
  Object.assign(state, { ref: true, tampered: encode({ ...profile(), publishedAt: first.post.publishedAt }) })
  await assert.rejects(run(), /contents/)
  assert.equal(state.writes.length + state.receipts.length, 0)
})

test('a timeout between branch creation and opening a PR reuses only the matching branch', async () => {
  const { state, run } = scenario()
  state.prFailed = true
  await assert.rejects(run(), /503/)
  assert.equal(state.receipts.length, 0)
  state.prFailed = false
  state.changes = [{ filename: 'src/server.js', status: 'modified', sha: blob }]
  await assert.rejects(run(), /change set/)
  state.changes = null
  assert.deepEqual(await run(), [42])
  assert.deepEqual(state.writes, ['/git/trees', '/git/commits', '/git/refs', '/pulls', '/pulls'])
})

test('a lost receipt reuses the existing PR, including closed and merged reviews', async () => {
  const { state, run } = scenario()
  state.ackLost = true
  await assert.rejects(run(), /503/)
  state.ackLost = false
  state.pr = { state: 'closed', merged: true }
  assert.deepEqual(await run(), [42])
  assert.equal(state.writes.length, 4)
  const closed = scenario()
  closed.state.pr = { state: 'closed', merged: false }
  assert.deepEqual(await closed.run(), [42])
  assert.equal(closed.state.writes.length, 0)
})

test('reject tampering, foreign PRs and unexpected branch contents before acknowledging', async () => {
  const card = profile()
  card.animal.name = 'Tampered'
  const bad = scenario([card])
  await assert.rejects(bad.run())
  assert.equal(bad.state.reads + bad.state.writes.length, 0)
  for (const override of [
    { pr: { user: { login: 'stranger' } } },
    { pr: { head: { ref: 'other', repo } } },
    { pr: {}, tampered: 'foreign' },
    { ref: true, tampered: 'foreign' },
  ]) {
    const { state, run } = scenario()
    Object.assign(state, override)
    await assert.rejects(run(), /Unexpected/)
    assert.equal(state.writes.length + state.receipts.length, 0)
  }
})

test('manual dispatch still processes only one batch', async () => {
  const { state, run } = scenario(Array.from({ length: 6 }, (_, i) => profile('Kite' + i)))
  assert.equal((await run(false, undefined, 'workflow_dispatch')).length, 5)
  assert.equal(state.grants, 1)
  assert.equal(state.cards.length, 1)
})

test('one scheduled run drains a full inbox in FIFO order with fresh grants and bounded writes', async () => {
  const cards = Array.from({ length: 41 }, (_, i) => profile('Kite' + i))
  const handles = cards.map((card) => card.author.handle)
  const { state, run } = scenario(cards)
  assert.equal((await run()).length, 40)
  assert.deepEqual(
    state.receipts.map((receipt) => receipt.handle),
    handles.slice(0, 40),
  )
  assert.equal(state.grants, 8)
  assert.equal(state.writes.length, 40 * 4)
  assert.deepEqual(state.pauses, Array(39 * 4).fill(1000))
  assert.equal(state.cards.length, 1)
})

test('a moving main stops new writes and resumes from the fresh checkout despite a stale event SHA', async () => {
  const { state, run } = scenario([profile(), profile('Tide')])
  // Recover a lost acknowledgment for the first submission even after a merge.
  state.pr = { state: 'closed', merged: true }
  state.main = 'f'.repeat(40)
  await assert.rejects(run(), /Main changed/)
  assert.deepEqual(state.writes, [])
  assert.equal(state.receipts.length, 1)
  assert.equal(state.cards.length, 1)
  assert.deepEqual(await run(false, state.main), [42])
  assert.deepEqual(state.writes, ['/git/trees', '/git/commits', '/git/refs', '/pulls'])
  assert.equal(state.receipts.length, 2)
  assert.equal(state.cards.length, 0)
})
