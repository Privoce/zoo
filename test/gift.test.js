import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, GameError } from '../src/game.js'

test('gift is a frozen, opt-in portrait. Only its recipient may collect, and only once', (t) => {
  const db = createGame(':memory:', 'http://127.0.0.1')
  t.after(() => db.close())
  const [a, b, c] = [1, 2, 3].map(() => db.forUser(db.register().id))
  const target = b.me().pet.id,
    original = a.me().pet
  const fail = (f, status) => assert.throws(f, (e) => e instanceof GameError && e.status === status)
  const gift = { type: 'gift', target, eventId: 'card-1' }
  fail(() => a.push({ ...gift, target: 'demo_frog' }), 400)
  fail(() => a.push({ ...gift, js: 'not allowed' }), 400)
  a.push(gift)
  const record = b.me().inbox[0]
  assert.equal(record.collected, false)
  assert.equal(b.park().animals.length, 1)
  assert.equal(c.me().inbox.length, 0)
  assert.equal(a.push(gift).duplicate, true)
  a.updatePet({ name: '改名以后', species: 'panda' })
  a.push({ type: 'recall' })
  const request = { event: record.id }
  fail(() => a.collect(request), 404)
  fail(() => c.collect(request), 404)
  fail(() => c.sketch(record.id), 404)
  b.collect(request)
  assert.equal(b.me().inbox[0].collected, true)
  const pet = b.park().animals.find((a) => a.kind === 'souvenir')
  assert.equal(pet.name, original.name)
  assert.equal(pet.species, original.species)
  assert.ok(!b.sketch(record.id).includes('改名以后'))
  fail(() => b.collect(request), 409)
  b.removePet({ target: pet.id })
  b.hide(request)
  fail(() => b.collect(request), 404)
  assert.ok(a.sketch(record.id).startsWith('// ZOO/1 '))
})

test('opt out or only allow deliveries from recent reciprocal greetings', (t) => {
  let now = Date.now()
  const game = createGame(
    ':memory:',
    'http://127.0.0.1',
    () => {},
    () => now,
  )
  t.after(() => game.close())
  const a = game.forUser(game.register().id),
    b = game.forUser(game.register().id),
    target = b.me().pet.id
  const link = { type: 'share', target, url: 'https://p5js.org/' }
  b.receive({ mode: 'mutual' })
  a.push({ type: 'wave', target })
  assert.throws(() => a.push(link), /暂不接收/)
  b.push({ type: 'wave', target: a.me().pet.id })
  assert.throws(() => a.push(link), /同意/)
  {
    const code = b.me().inviteCode
    a.push({ type: 'visit', code })
    a.move({ code, x: 0.45, y: 0.5 })
    b.move({ code: 'me', x: 0.5, y: 0.5 })
    a.talk({ code, target, action: 'agree' })
    b.talk({ code: 'me', target: a.me().pet.id, action: 'agree' })
  }
  a.push(link)
  b.receive({ mode: 'off' })
  assert.throws(() => a.push({ type: 'gift', target }), /暂不接收/)
  now += 31 * 86400 * 1000
  a.push({ type: 'visit', code: b.me().inviteCode })
  b.receive({ mode: 'mutual' })
  assert.throws(() => a.push(link), /暂不接收/)
  b.receive({ mode: 'park' })
  assert.throws(() => a.push(link), /同意/)
  {
    const code = b.me().inviteCode
    a.push({ type: 'visit', code })
    a.move({ code, x: 0.45, y: 0.5 })
    b.move({ code: 'me', x: 0.5, y: 0.5 })
    a.talk({ code, target, action: 'agree' })
    b.talk({ code: 'me', target: a.me().pet.id, action: 'agree' })
  }
  a.push(link)
})
