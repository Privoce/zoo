import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createGame, GameError } from '../src/game.js'

const base = 'http://127.0.0.1:4321'
const day = 86_400_000
const start = Date.UTC(2026, 0, 1, 12)
const cat = { name: '芒果', species: 'cat', color: '#ffcc66', level: 3 }

function fixture(t) {
  let now = start
  const changes = []
  const game = createGame(
    ':memory:',
    base,
    (rooms) => changes.push(rooms),
    () => now,
  )
  t.after(() => game.close())
  function player() {
    const account = game.register()
    return { ...account, ...game.forUser(account.id) }
  }
  return {
    player,
    changes,
    advance(ms) {
      now += ms
    },
  }
}
const rejects = (fn, status) => assert.throws(fn, (e) => e instanceof GameError && e.status === status)
const events = (actor, type) => actor.me().inbox.filter((e) => e.type === type)
const visit = (visitor, host) => visitor.push({ type: 'visit', code: host.me().inviteCode })
const see = (viewer, other, code) => viewer.park({ code }).animals.find((p) => p.id === other.id)
const wave = (from, to) => from.push({ type: 'wave', target: to.id })
const souvenirs = (owner) => owner.park().animals.filter((a) => a.kind === 'souvenir')
function readCard(source) {
  const line = source.split('\n')[0]
  assert.match(line, /^\/\/ ZOO\/1 /)
  return JSON.parse(line.slice('// ZOO/1 '.length))
}

test('SQLite restart preserves accounts, scoped keys, visits, event history and deduplication', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'zoo-game-'))
  const open = () => createGame(join(dir, 'test.sqlite'), base, undefined, () => start)
  let game
  t.after(() => {
    game?.close()
    rmSync(dir, { recursive: true, force: true })
  })
  game = open()
  const host = game.register(),
    guest = game.register()
  const a = game.forUser(host.id),
    b = game.forUser(guest.id)
  const hook = a.credential({ scope: 'hook' }).token
  const mcp = a.credential({ scope: 'mcp' }).token
  const feed = { type: 'feed', eventId: 'before-restart', tokens: 1_500 }
  a.push(feed)
  a.move({ code: 'me', x: 0.13, y: 0.65 })
  visit(b, a)
  const before = a.me()
  game.close()
  game = undefined
  game = open()
  for (const [token, scope] of [
    [host.token, 'web'],
    [hook, 'hook'],
    [mcp, 'mcp'],
  ]) {
    assert.equal(game.authenticate(token, scope), host.id)
    for (const other of ['web', 'hook', 'mcp'].filter((s) => s !== scope)) {
      rejects(() => game.authenticate(token, other), 401)
    }
  }
  const restored = game.forUser(host.id)
  assert.deepEqual(restored.me(), before)
  assert.equal(see(restored, host).x, 0.13)
  assert.equal(see(restored, guest).kind, 'visitor')
  assert.equal(restored.push(feed).duplicate, true)
  assert.equal(restored.me().pet.xp, 2)
  const next = restored.credential({ scope: 'hook' }).token
  rejects(() => game.authenticate(hook, 'hook'), 401)
  assert.equal(game.authenticate(next, 'hook'), host.id)
  assert.equal(game.authenticate(mcp, 'mcp'), host.id)
})

test('daily XP is capped per user, carries levels across UTC midnight and needs no token count', (t) => {
  const { player, advance } = fixture(t)
  const a = player(),
    b = player()
  const feed = (tokens) => a.push({ type: 'feed', tokens }).gained
  assert.equal(a.push({ type: 'feed' }).gained, 1)
  assert.deepEqual([feed(999), feed(1000), feed(10_000)], [1, 2, 2])
  assert.deepEqual(a.me().today, { earned: 6, limit: 6 })
  assert.equal(a.me().pet.level, 2)
  assert.equal(b.push({ type: 'feed', tokens: 10_000_000 }).gained, 3)
  advance(day / 2 - 1)
  assert.equal(feed(10_000), 0)
  assert.equal(events(a, 'feed').length, 4)
  advance(1)
  assert.equal(a.me().today.earned, 0)
  assert.equal(feed(10_000), 3)
  assert.equal(a.me().pet.xp, 9)
  for (const invalid of [-1, 1.5, '1000', NaN, 10_000_001]) rejects(() => feed(invalid), 400)
  assert.equal(a.me().pet.xp, 9)
})

test('event keys deduplicate retries per player, reject changes and survive failed writes', (t) => {
  const { player, changes, advance } = fixture(t)
  const a = player(),
    b = player()
  const feed = { type: 'feed', tokens: 1000, eventId: 'editor:1' }
  const result = a.push(feed)
  const count = changes.length
  assert.deepEqual(a.push({ eventId: 'editor:1', tokens: 1000, type: 'feed' }), { ...result, duplicate: true })
  rejects(() => a.push({ ...feed, tokens: 1 }), 409)
  rejects(() => a.push({ type: 'recall', eventId: feed.eventId }), 409)
  assert.equal(changes.length, count)
  assert.equal(a.me().pet.xp, 2)
  assert.equal(b.push(feed).gained, 2)
  const code = a.me().inviteCode
  const attempt = { type: 'visit', eventId: 'editor:2', code }
  a.openHome({ open: false })
  rejects(() => b.push(attempt), 404)
  a.openHome({ open: true })
  b.push(attempt)
  assert.ok(changes.at(-1).has(a.id))
  assert.ok(changes.at(-1).has(b.id))
  assert.equal(events(a, 'visit').length, 1)
  advance(7 * day + 1)
  assert.equal(a.push(feed).gained, 2)
  assert.equal(a.me().pet.xp, 4)
})

test('visits renew without a second arrival, expire at 24h, and leave the permanent resident at home', (t) => {
  const { player, advance } = fixture(t)
  const a = player(),
    b = player()
  const code = a.me().inviteCode
  assert.equal(b.park({ code }).joined, false)
  rejects(() => b.move({ code, x: 0.4, y: 0.5 }), 403)
  visit(b, a)
  assert.equal(see(b, b).kind, 'resident')
  assert.equal(see(a, b).until, start + day)
  b.move({ code, x: 0.4, y: 0.5 })
  assert.equal(see(a, b).x, 0.4)
  rejects(() => b.move({ code, x: -1, y: 0.5 }), 400)
  advance(1000)
  visit(b, a)
  assert.equal(see(a, b).until, start + day + 1000)
  assert.equal(events(a, 'visit').length, 1)
  advance(day - 1)
  assert.equal(b.park({ code }).joined, true)
  assert.equal(b.me().away, 1)
  advance(1)
  assert.equal(see(a, b), undefined)
  assert.equal(b.me().away, 0)
  assert.equal(see(a, a).kind, 'resident')
  rejects(() => wave(a, b), 403)
  visit(b, a)
  assert.equal(events(a, 'visit').length, 2)
})

test('residents move at either home address without moving their projections', (t) => {
  const { player, changes } = fixture(t)
  const a = player(),
    b = player()
  const code = a.me().inviteCode
  a.move({ code: 'me', x: 0.04, y: 0.94 })
  assert.equal(see(b, a, code).x, 0.04)
  assert.equal(see(b, a, code).y, 0.94)
  a.move({ code: 'plaza', x: 0.4, y: 0.5 })
  a.move({ code, x: 0.74, y: 0.36 })
  assert.deepEqual(changes.at(-1), new Set([a.id]))
  assert.equal(see(a, a).x, 0.74)
  assert.equal(see(b, a, code).y, 0.36)
  assert.equal(see(b, a, 'plaza').x, 0.4)
  assert.equal(see(b, a, 'plaza').y, 0.5)
})

test('recall, closing a home, and rotating an invitation each withdraw the right projections', (t) => {
  const { player } = fixture(t)
  const a = player(),
    b = player(),
    c = player()
  const old = a.me().inviteCode
  rejects(() => visit(a, a), 400)
  visit(b, a)
  visit(b, c)
  b.push({ type: 'recall' })
  assert.equal(b.me().away, 0)
  for (const owner of [a, c]) assert.equal(see(owner, b), undefined)
  assert.equal(see(b, b, 'plaza'), undefined)
  visit(b, a)
  visit(b, c)
  a.openHome({ open: false })
  assert.equal(see(a, b), undefined)
  assert.ok(see(c, b))
  rejects(() => b.park({ code: old }), 404)
  a.openHome({ open: true })
  assert.equal(b.park({ code: old }).joined, false)
  visit(b, a)
  const { inviteCode } = a.rotateInvite()
  assert.notEqual(inviteCode, old)
  assert.equal(see(a, b), undefined)
  rejects(() => b.push({ type: 'visit', code: old }), 404)
  visit(b, a)
  assert.equal(b.park({ code: inviteCode }).joined, true)
})

test('a full home can renew a visit, rejects another visitor, then reuses a vacated slot', (t) => {
  const { player } = fixture(t)
  const host = player()
  const visitors = Array.from({ length: 11 }, player)
  visitors.forEach((v) => visit(v, host))
  const late = player()
  visit(visitors[0], host)
  rejects(() => visit(late, host), 409)
  assert.equal(see(host, late), undefined)
  visitors[2].push({ type: 'recall' })
  visit(late, host)
  assert.equal(host.park().animals.length, 12)
  assert.equal(new Set(host.park().animals.map((p) => p.slot)).size, 12)
})

function agree(a, b) {
  a.move({ code: 'plaza', x: 0.4, y: 0.4 })
  b.move({ code: 'plaza', x: 0.5, y: 0.4 })
  a.talk({ code: 'plaza', target: b.id, action: 'agree' })
  b.talk({ code: 'plaza', target: a.id, action: 'agree' })
}

test('a shared link stays between two users, handles retries, and can be hidden independently', (t) => {
  const { player, advance } = fixture(t)
  const a = player(),
    b = player(),
    c = player()
  visit(a, c)
  visit(b, c)
  const link = { type: 'share', target: b.id, url: 'https://youtu.be/zoo', title: ' 看看它 ', eventId: 'link-1' }
  rejects(() => a.push(link), 403)
  agree(a, b)
  a.push(link)
  assert.equal(a.push(link).duplicate, true)
  const [received] = events(b, 'share')
  assert.deepEqual(received.link, { url: link.url, domain: 'youtu.be', category: 'video', title: '看看它' })
  assert.deepEqual(events(a, 'share'), [received])
  assert.deepEqual(events(c, 'share'), [])
  for (const page of [c.park(), c.park({ code: 'plaza' }), c.park({ code: a.me().inviteCode })]) {
    assert.ok(!JSON.stringify(page).includes(link.url))
  }
  c.hide({ event: received.id })
  assert.equal(events(b, 'share').length, 1)
  b.hide({ event: received.id })
  assert.deepEqual(events(b, 'share'), [])
  assert.equal(events(a, 'share').length, 1)
  const next = { ...link, eventId: 'link-2', url: 'https://news.example.org/article' }
  advance(2499)
  rejects(() => a.push(next), 429)
  advance(1)
  a.push(next)
  assert.equal(events(b, 'share')[0].link.category, 'news')
  advance(30 * day)
  assert.deepEqual(events(a, 'share'), [])
})

test('links reject malformed URLs, embedded credentials, control characters and unsupported categories', (t) => {
  const { player } = fixture(t)
  const a = player(),
    b = player()
  const share = { type: 'share', target: b.id, url: 'https://example.org' }
  for (const url of [
    'example.org',
    'file:///local',
    'data:text/plain,hi',
    'https://name:pw@example.org',
    'https://exam\nple.org',
  ]) {
    rejects(() => a.push({ ...share, url }), 400)
  }
  rejects(() => a.push({ ...share, title: 'a\u202eb' }), 400)
  rejects(() => a.push({ ...share, category: 'other' }), 400)
  assert.deepEqual(events(b, 'share'), [])
  agree(a, b)
  a.push(share)
  assert.equal(events(b, 'share')[0].link.url, 'https://example.org/')
  a.push({ type: 'recall' })
  rejects(() => b.push({ ...share, target: a.id }), 403)
})

test('blocking removes mutual visits, hides both projections in common spaces and stops direct actions', (t) => {
  const { player } = fixture(t)
  const a = player(),
    b = player(),
    c = player()
  visit(a, b)
  visit(b, a)
  visit(a, c)
  visit(b, c)
  a.block({ target: b.id, blocked: true })
  assert.deepEqual(
    a.me().blocked.map((p) => p.id),
    [b.id],
  )
  for (const [viewer, other] of [
    [a, b],
    [b, a],
  ]) {
    for (const space of [undefined, 'plaza', c.me().inviteCode])
      assert.equal(see(viewer, other, space), undefined)
    rejects(() => visit(viewer, other), 404)
    rejects(() => wave(viewer, other), 403)
    rejects(() => viewer.push({ type: 'share', target: other.id, url: 'https://example.org' }), 403)
  }
  assert.ok(see(c, a))
  assert.ok(see(c, b))
  b.block({ target: a.id, blocked: true })
  a.block({ target: b.id, blocked: false })
  rejects(() => wave(a, b), 403)
  b.block({ target: a.id, blocked: false })
  assert.equal(see(a, b), undefined)
  assert.equal(see(b, a), undefined)
  assert.ok(see(a, b, 'plaza'))
  wave(a, b)
})

test('reciprocal waves create a private, immutable pair sketch, never a live credential', (t) => {
  const { player } = fixture(t)
  const a = player(),
    b = player(),
    observer = player()
  assert.equal(wave(a, b).duet, false)
  rejects(() => wave(a, a), 403)
  const reply = { type: 'wave', target: a.id, eventId: 'hello' }
  assert.equal(b.push(reply).duet, true)
  assert.equal(b.push(reply).duplicate, true)
  assert.equal(events(b, 'duet').length, 1)
  const [photo] = events(a, 'duet')
  const source = a.sketch(photo.id)
  assert.equal(b.sketch(photo.id), source)
  assert.deepEqual(readCard(source), [...readCard(b.sketch()), ...readCard(a.sketch())])
  for (const user of [a, b]) {
    for (const secret of [user.id, user.token, user.me().inviteCode]) assert.ok(!source.includes(secret))
  }
  rejects(() => observer.sketch(photo.id), 404)
  rejects(() => a.sketch(events(a, 'wave')[0].id), 404)
  a.updatePet({ name: '新名字' })
  assert.equal(a.sketch(photo.id), source)
  a.hide({ event: photo.id })
  rejects(() => a.sketch(photo.id), 404)
  assert.equal(b.sketch(photo.id), source)
})

test('a wave exactly one day later cannot complete an expired pair', (t) => {
  const { player, advance } = fixture(t)
  const a = player(),
    b = player()
  wave(a, b)
  advance(day)
  visit(a, b)
  assert.equal(wave(b, a).duet, false)
  assert.deepEqual(events(a, 'duet'), [])
})

test('demo animals yield labelled local photos only while present, and make way for real visitors', (t) => {
  const { player, advance } = fixture(t)
  const first = player()
  const demo = first.park({ code: 'plaza' }).animals.find((a) => a.kind === 'demo' && a.slot === 1)
  const response = wave(first, demo)
  assert.equal(response.duet, true)
  assert.match(response.message, /示例/)
  const second = player()
  assert.equal(see(first, demo, 'plaza'), undefined)
  assert.deepEqual(events(second, 'duet'), [])
  advance(2500)
  rejects(() => wave(first, demo), 403)
  const full = [first, second, ...Array.from({ length: 22 }, player)]
  const late = player()
  assert.equal(late.park({ code: 'plaza' }).joined, false)
  rejects(() => late.push({ type: 'visit', code: 'plaza' }), 409)
  full.at(-1).push({ type: 'recall' })
  late.push({ type: 'visit', code: 'plaza' })
  const plaza = late.park({ code: 'plaza' })
  assert.equal(plaza.joined, true)
  assert.equal(plaza.animals.length, 24)
  assert.ok(plaza.animals.every((a) => a.kind === 'visitor'))
})

test('imports accept only one or two validated animal records and cannot confer account powers', (t) => {
  const { player } = fixture(t)
  const a = player(),
    b = player()
  for (const invalid of [
    null,
    [],
    [cat, cat, cat],
    a.sketch(),
    [{ ...cat, id: b.id }],
    [{ ...cat, kind: 'resident' }],
    [{ ...cat, xp: 9000 }],
    [{ ...cat, color: 'red' }],
    [{ ...cat, level: 0 }],
    [{ ...cat, level: 10000 }],
    [{ ...cat, species: 'missing' }],
    [cat, { ...cat, name: '<script>' }],
    [{ ...cat, name: 'a\nb' }],
  ])
    rejects(() => a.importPet(invalid), 400)
  assert.deepEqual(souvenirs(a), [])
  a.importPet(readCard(b.sketch()))
  const [copy] = souvenirs(a)
  assert.equal(copy.name, b.me().pet.name)
  assert.notEqual(copy.id, b.id)
  assert.equal(copy.xp, 0)
  rejects(() => wave(a, copy), 403)
  b.removePet({ target: copy.id })
  assert.equal(souvenirs(a).length, 1)
  a.importPet([cat, cat])
  a.importPet([cat, cat])
  rejects(() => a.importPet([cat, cat]), 400)
  assert.equal(souvenirs(a).length, 5)
  a.importPet([cat])
  assert.equal(souvenirs(a).length, 6)
  a.removePet({ target: copy.id })
  assert.equal(souvenirs(a).length, 5)
  assert.equal(a.me().pet.xp, 0)
})

test('a souvenir never takes the slot of a remaining visitor after a different guest leaves', (t) => {
  const { player } = fixture(t)
  const a = player(),
    b = player(),
    c = player()
  visit(b, a)
  visit(c, a)
  b.push({ type: 'recall' })
  a.importPet([cat])
  const slots = a.park().animals.map((p) => p.slot)
  assert.equal(new Set(slots).size, slots.length)
})
