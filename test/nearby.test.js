import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createGame, GameError } from '../src/game.js'
import { initialPosition } from '../public/positions.js'

const minute = 60_000
const start = Date.UTC(2026, 0, 1, 12)
const base = 'http://127.0.0.1'
const rejects = (fn, status) => assert.throws(fn, (e) => e instanceof GameError && e.status === status)
const pair = (a, b, code = 'plaza') => a.nearby({ code }).find((row) => row.target === b.id)
const move = (a, x, y, code = 'plaza') => a.move({ code, x, y })
const talk = (a, b, action, code = 'plaza') => a.talk({ code, target: b.id, action })
const send = (a, b, text, code = 'plaza') => a.talk({ code, target: b.id, action: 'send', text })
const connect = (a, b, code = 'plaza') => {
  move(a, 0.5, 0.5, code)
  move(b, 0.6, 0.5, code)
  talk(a, b, 'agree', code)
  talk(b, a, 'agree', code)
  send(a, b, '林间密语', code)
}

function fixture(t) {
  let now = start
  const game = createGame(':memory:', base, undefined, () => now)
  t.after(() => game.close())
  const player = () => {
    const { id } = game.register()
    return { id, ...game.forUser(id) }
  }
  return {
    a: player(),
    b: player(),
    c: player(),
    advance(ms) {
      now += ms
    },
  }
}

test('initial anchors are stable, but spawn proximity and motion in another park never authorize chat', (t) => {
  const { a, b, c } = fixture(t)
  assert.deepEqual(initialPosition(0), [0.495, 0.51])
  assert.deepEqual(initialPosition(1), [0.167, 0.38])
  assert.equal(new Set(Array.from({ length: 24 }, (_, i) => initialPosition(i).join(','))).size, 24)
  const code = a.me().inviteCode
  b.push({ type: 'visit', code })
  move(b, 0.495, 0.51, code)
  move(a, 0.495, 0.51, 'plaza')
  assert.deepEqual(pair(a, b, 'me'), {
    target: b.id,
    positioned: false,
    otherPositioned: true,
    distance: 0,
    near: false,
    mine: false,
    theirs: false,
    active: false,
    messages: [],
  })
  assert.deepEqual(c.nearby({ code }), [])
  rejects(() => talk(c, b, 'agree', code), 403)
  rejects(() => talk(a, b, 'agree', 'me'), 403)
  move(a, 0.675, 0.51, 'me')
  assert.equal(pair(a, b, 'me').near, true)
  assert.equal(pair(b, a, code).near, true)
  move(a, 0.64, 0.64, 'me')
  assert.equal(pair(a, b, 'me').near, false) // Each component fits, but not the diagonal.
  rejects(() => talk(b, a, 'agree', code), 403)
})

test('only two current, consenting humans in this room can see their texts', (t) => {
  const { a, b, c } = fixture(t)
  const code = a.me().inviteCode
  b.push({ type: 'visit', code })
  move(a, 0.6, 0.6, 'me')
  move(b, 0.6, 0.6, code)
  for (const p of [a, b, c]) move(p, 0.6, 0.6)
  assert.equal(a.nearby({ code: 'plaza' }).length, 2) // no demo animals
  rejects(() => talk(a, a, 'agree'), 403)
  rejects(() => talk(a, { id: 'demo_frog' }, 'agree'), 403)
  a.importPet([{ name: '来客', species: 'cat', color: '#228899', level: 1 }])
  const replica = a.park().animals.find((p) => p.kind === 'souvenir')
  assert.equal(a.nearby({ code: 'me' }).length, 1)
  rejects(() => talk(a, replica, 'agree', 'me'), 403)

  rejects(() => send(b, a, '还没同意'), 403)
  assert.equal(talk(a, b, 'agree').active, false)
  assert.equal(pair(a, b).mine, true)
  assert.equal(pair(b, a).theirs, true)
  assert.equal(pair(b, a).mine, false)
  rejects(() => send(a, b, '不可以'), 403)
  rejects(() => send(b, a, '也不可以'), 403)
  assert.equal(talk(b, a, 'agree').active, true)
  const expected = [
    { from: a.id, text: '在吗？', at: start },
    { from: b.id, text: '在 🌳', at: start },
  ]
  send(a, b, '  在吗？ ')
  assert.deepEqual(send(b, a, '在 🌳').messages, expected)
  assert.deepEqual(pair(a, b).messages, expected)
  assert.deepEqual(pair(b, a).messages, expected)
  assert.deepEqual(pair(c, a).messages, [])
  assert.equal(pair(c, b).theirs, false)
  assert.deepEqual(pair(a, b, 'me').messages, [])
  rejects(() => send(b, a, '不同园区', code), 403)
  for (const p of [a, b, c]) {
    assert.ok(!JSON.stringify([p.me(), p.park({ code: 'plaza' })]).includes('在吗？'))
  }
})

test('leave, separation and blocking revoke both consents, including between two reads', (t) => {
  const { a, b } = fixture(t)
  for (const end of [
    () => talk(b, a, 'leave'),
    () => {
      move(b, 0.95, 0.9)
      move(b, 0.6, 0.5)
    },
    () => {
      a.block({ target: b.id, blocked: true })
      assert.equal(pair(a, b), undefined)
      assert.equal(pair(b, a), undefined)
      rejects(() => send(b, a, '屏蔽期间'), 403)
      a.block({ target: b.id, blocked: false })
    },
    () => {
      b.push({ type: 'recall' })
      assert.equal(pair(a, b), undefined)
      b.push({ type: 'visit', code: 'plaza' })
      move(b, 0.6, 0.5)
    },
  ]) {
    connect(a, b)
    end()
    assert.equal(pair(a, b).near, true)
    assert.equal(pair(a, b).mine, false)
    assert.equal(pair(b, a).mine, false)
    rejects(() => send(a, b, '已结束'), 403)
    talk(a, b, 'agree')
    assert.equal(talk(b, a, 'agree').messages.length, 0)
    talk(a, b, 'leave')
  }
})

test('a same-transaction visit expiry and a host closing their park both end visitor-to-visitor chat', (t) => {
  const { a, b, c, advance } = fixture(t)
  const code = a.me().inviteCode
  const enter = (who) => who.push({ type: 'visit', code })
  enter(b)
  advance(24 * 60 * minute - minute)
  enter(c)
  connect(b, c, code)
  advance(minute)
  enter(b)
  move(b, 0.5, 0.5, code)
  assert.equal(pair(c, b, code).active, false)
  rejects(() => send(c, b, '上一轮', code), 403)
  connect(b, c, code)
  a.openHome({ open: false })
  a.openHome({ open: true })
  enter(b)
  enter(c)
  move(b, 0.5, 0.5, code)
  move(c, 0.6, 0.5, code)
  assert.deepEqual(pair(b, c, code).messages, [])
  assert.equal(pair(c, b, code).mine, false)
})

test('a pending invitation and an active chat expire without renewal from reads, retries or sends', (t) => {
  const { a, b, advance } = fixture(t)
  move(a, 0.4, 0.4)
  move(b, 0.5, 0.5)
  talk(a, b, 'agree')
  advance(9 * minute)
  talk(a, b, 'agree')
  advance(minute)
  assert.equal(talk(b, a, 'agree').active, false)
  assert.equal(talk(a, b, 'agree').active, true)
  advance(10 * minute - 1)
  send(a, b, '最后一秒')
  assert.equal(pair(b, a).messages.length, 1)
  advance(1)
  rejects(() => send(b, a, '过期'), 403)
  assert.equal(pair(a, b).active, false)
  assert.deepEqual(pair(b, a).messages, [])
})

test('chat validates each action, forbids smuggling text via consent, and bounds its transcript', (t) => {
  const { a, b } = fixture(t)
  const target = b.id,
    code = 'plaza'
  for (const body of [
    { action: 'agree', text: '夹带' },
    { action: 'leave', text: '' },
    { action: 'send', text: '你好', from: b.id },
    { action: 'send', text: '你好', x: 0.5, y: 0.5 },
    { action: 'accept' },
    { action: 'send' },
    ...['  ', '\u200b', 'a\u0000b', 'a\u202eb', 'x'.repeat(281)].map((text) => ({ action: 'send', text })),
  ])
    rejects(() => a.talk({ target, code, ...body }), 400)
  connect(a, b)
  for (let n = 1; n <= 41; n++) send(a, b, String(n))
  const { messages } = pair(b, a)
  assert.equal(messages.length, 40)
  assert.equal(messages[0].text, '2')
  assert.equal(messages.at(-1).text, '41')
})

test('restarting Zoo retains positions but never restores private texts or old consent', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'zoo-chat-'))
  const open = () => createGame(join(dir, 'db.sqlite'), base, undefined, () => start)
  let game = open()
  t.after(() => {
    game.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const a = game.register(),
    b = game.register()
  connect({ ...a, ...game.forUser(a.id) }, { ...b, ...game.forUser(b.id) })
  game.close()
  game = open()
  const row = pair(game.forUser(a.id), b)
  assert.equal(row.near, true)
  assert.equal(row.active, false)
  assert.deepEqual(row.messages, [])
})
