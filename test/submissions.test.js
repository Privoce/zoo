import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runWorker } from '../scripts/submissions.mjs'
import { guestCard } from '../src/guest.js'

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

// No HTTP traffic. Keep the queue and GitHub state across retries.
function scenario(cards = [profile()]) {
  const writes = []
  const receipts = []
  const state = { cards, writes, receipts, reads: 0 }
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
      return result({ value: 'review-secret' })
    }
    const card = cards[0]
    const handle = card?.author.handle
    const filename = 'animals/' + handle + '.json'
    const content = JSON.stringify(card, null, 2) + '\n'
    const branch = 'zoo/submit-' + handle
    if (url === inbox) {
      assert.equal(headers.authorization, 'Bearer review-secret')
      assert.equal(method, 'POST')
      if (payload.action === 'next') return result({ card: card ?? null })
      assert.deepEqual(payload, { action: 'ack', handle, number: 42 })
      if (state.ackLost) return result({}, 503)
      receipts.push(payload)
      cards.shift()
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
      if (path === '/commits/main') return result({ sha: env.GITHUB_SHA, commit: { tree: { sha: baseTree } } })
      if (path === '/git/ref/heads/' + branch)
        return state.ref ? result({ object: { sha: head } }) : result({}, 404)
      if (path === '/compare/' + env.GITHUB_SHA + '...' + head)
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
      assert.deepEqual(payload.parents, [env.GITHUB_SHA])
      assert.equal(payload.tree, tree)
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
    if (state.prFailed) return result({}, 503)
    state.pr = { state: 'open' }
    return result(review)
  }
  return { state, run: (probe = false) => runWorker({ env, request, probe }) }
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

test('one scheduled run processes at most five submissions', async () => {
  const { state, run } = scenario(Array.from({ length: 6 }, (_, i) => profile('Kite' + i)))
  state.pr = { state: 'open' }
  assert.equal((await run()).length, 5)
  assert.equal(state.cards.length, 1)
})
