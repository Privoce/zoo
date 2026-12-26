import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { createGame } from '../src/game.js'
import { loadCreators } from '../src/creators.js'

const base = 'http://127.0.0.1:4321'
const starter = { name: 'Capi', species: 'capybara', color: '#ff5429' }
function file(t) {
  const dir = mkdtempSync(join(tmpdir(), 'zoo-game-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return join(dir, 'db.sqlite')
}
function open(t, path = ':memory:', creators = []) {
  const game = createGame(path, base, undefined, undefined, { creators })
  t.after(() => game.close())
  const player = () => {
    const { id, token } = game.register()
    return { id, token, ...game.forUser(id) }
  }
  return { game, player }
}

test('New readers subscribe to one canonical Capi without owning an animal', (t) => {
  const { game, player } = open(t, ':memory:', loadCreators())
  for (let i = 0; i < 12; i++) {
    const p = player()
    assert.deepEqual(p.me().pet, { id: p.id })
    assert.equal(p.me().hasAnimal, false)
    assert.equal(p.me().joined, false)
    assert.equal(p.park().animals.length, 1)
    const creator = p.park().animals[0]
    assert.equal(creator.mine, false)
    assert.equal(creator.id, 'creator_suhan1996')
    assert.equal(creator.author.name, 'Han Su')
    assert.equal(creator.kind, 'creator')
    for (const [k, v] of Object.entries(starter)) assert.equal(creator[k], v)
    assert.equal(p.library().animals.find((a) => a.id === creator.id).mode, 'follow')
    assert.equal(p.ability(creator.id).trigger, 'idle')
    assert.match(p.sketch(creator.id), /Capi/)
    assert.deepEqual(p.park({ code: 'plaza' }).animals, [])
    assert.ok(p.library().animals.find((a) => a.author?.handle === 'suhan1996'))
    assert.equal(
      p.library().animals.some((a) => a.id.startsWith('demo_')),
      false,
    )
    assert.throws(() => p.move({ code: 'plaza', x: 0.3, y: 0.3 }), { status: 403 })
    assert.throws(() => p.park({ code: 'ABCDEF12' }), { status: 400 })
    assert.throws(() => p.park({ code: p.id }), { status: 400 })
    assert.throws(() => p.space({ joined: 1 }), { status: 400 })
    assert.throws(() => p.space({ joined: true, target: p.id }), { status: 400 })
  }
  assert.equal(game.db.prepare('SELECT COUNT(*) n FROM space_members').get().n, 0)
  assert.deepEqual(game.catalog(), [])
  assert.throws(() => game.feed('demo_frog'), { status: 404 })
})

test('Owner customization is strict and home never shows another player', (t) => {
  const { player } = open(t)
  const a = player(),
    b = player()
  for (const p of [a, b]) p.createAnimal({ name: '风', species: 'cat', color: '#00aaff' })
  for (const args of [
    {},
    { name: '!' },
    { name: 'x'.repeat(13) },
    { color: '#bad' },
    { species: 'bad' },
    { name: '云', id: b.id },
    { xp: 4 },
  ]) {
    assert.throws(() => a.updatePet(args), { status: 400 })
  }
  a.updatePet({ name: '云', species: 'cat', color: '#00ff00' })
  assert.deepEqual(b.me().pet, { ...{ name: '风', species: 'cat', color: '#00aaff' }, id: b.id })
  a.move({ code: 'me', x: 0.33, y: 0.55 })
  for (const p of [a, b]) p.space({ joined: true })
  assert.equal(a.park().animals.length, 2)
  assert.equal(a.park().animals[0].x, 0.33)
  const plaza = b.park({ code: 'plaza' }).animals
  assert.equal(plaza.length, 2)
  assert.equal(plaza.find((p) => p.id === a.id).name, '云')
  assert.equal(plaza.find((p) => p.id === a.id).x, null)
  assert.equal(a.nearby().length, 0)
  b.space({ joined: false })
  assert.equal(a.park({ code: 'plaza' }).animals.length, 1)
  assert.equal(b.park({ code: 'plaza' }).animals.length, 0)
  assert.equal(
    a.library().animals.some((p) => p.id === b.id),
    false,
  )
})

test('One-time migration requires exact historical name, species, palette and row position', (t) => {
  const path = file(t)
  const db = new DatabaseSync(path)
  db.exec(`CREATE TABLE users(id TEXT PRIMARY KEY, secret TEXT UNIQUE, mcp TEXT UNIQUE, hook TEXT UNIQUE, invite TEXT UNIQUE,name TEXT,species TEXT,color TEXT,xp INTEGER DEFAULT 0,x REAL,y REAL);
  CREATE TABLE events(message TEXT);INSERT INTO events VALUES('preserved');
  CREATE TABLE visits(pet TEXT,room TEXT,until INTEGER);INSERT INTO visits VALUES('p1','plaza',9999999999999);
`)
  const traits = [
    ['栗子', 'capybara', '#d39361'],
    ['汤圆', 'dog', '#eeaa2d'],
    ['改过名字', 'deer', '#a66641'],
    ['麻薯', 'cat', '#ef7bb3'],
    ['小满', 'penguin', '#008833'],
    ['南瓜', 'panda', '#fffdf8'],
    ['橘子', 'fox', '#fa6c28'],
    ['栗子', 'capybara', '#ff5429'],
    ['Capi', 'capybara', '#ff5429'],
  ]
  const hash = (s) => createHash('sha256').update(s).digest('hex')
  for (const [index, values] of traits.entries()) {
    const n = index + 1
    db.prepare('INSERT INTO users(id,secret,mcp,hook,name,species,color,xp) VALUES(?,?,?,?,?,?,?,?)').run(
      'p' + n,
      hash('web' + n),
      hash('mcp' + n),
      hash('hook' + n),
      ...values,
      17,
    )
  }
  db.close()
  let game = createGame(path, base)
  for (const n of [1, 2, 6, 7, 9]) {
    const reader = game.forUser('p' + n)
    assert.deepEqual(reader.me().pet, { id: 'p' + n })
    assert.equal(reader.me().hasAnimal, false)
    assert.deepEqual(
      reader.park().animals.map((p) => p.id),
      ['creator_suhan1996'],
    )
  }
  for (const n of [3, 4, 5, 8]) {
    const [name, species, color] = traits[n - 1]
    assert.equal(game.forUser('p' + n).me().hasAnimal, true)
    assert.equal(game.forUser('p' + n).park().animals[1].id, 'creator_suhan1996')
    assert.deepEqual(game.forUser('p' + n).me().pet, { id: 'p' + n, name, species, color })
  }
  for (const kind of ['web', 'mcp', 'hook']) assert.equal(game.authenticate(kind + '7', kind), 'p7')
  assert.equal(game.forUser('p1').me().joined, false)
  assert.equal(game.db.prepare('SELECT xp FROM users WHERE id=?').get('p7').xp, 17)
  assert.equal(game.db.prepare('SELECT message FROM events').get().message, 'preserved')
  const custom = { name: '橘子', species: 'fox', color: '#fa6c28' }
  game.forUser('p7').createAnimal(custom)
  game.forUser('p1').subscribe({ target: 'creator_suhan1996', mode: 'off' })
  game.close()
  game = open(t, path).game
  assert.deepEqual(game.forUser('p7').me().pet, { id: 'p7', ...custom })
  assert.equal(game.forUser('p1').park().animals.length, 0)
})

test('Scoped keys and an idempotent publication survive a local restart', (t) => {
  const path = file(t)
  const first = createGame(path, base)
  const { id, token } = first.register(),
    user = first.forUser(id)
  const hook = user.credential({ scope: 'hook' }).token,
    mcp = user.credential({ scope: 'mcp' }).token
  const post = { url: 'https://example.org/', eventId: 'idempotent' }
  user.createAnimal({ name: '风', species: 'cat', color: '#00aaff' })
  user.publish(post)
  first.close()
  const { game } = open(t, path)
  for (const [value, scope] of [
    [token, 'web'],
    [mcp, 'mcp'],
    [hook, 'hook'],
  ]) {
    assert.equal(game.authenticate(value, scope), id)
    for (const other of ['web', 'hook', 'mcp'].filter((x) => x !== scope))
      assert.throws(() => game.authenticate(value, other), { status: 401 })
  }
  assert.equal(game.forUser(id).publish(post).duplicate, true)
  assert.equal(game.feed(id).posts.length, 1)
})

test('A subscriber can unfollow without a new default or grant appearing on restart', (t) => {
  const path = file(t),
    game = createGame(path, base)
  const { id } = game.register(),
    p = game.forUser(id),
    target = 'creator_suhan1996'
  const rev = p.ability(target).revision
  assert.throws(() => p.subscribe({ target, mode: 'adopt' }), { status: 403 })
  assert.equal(p.park().animals.length, 1)
  p.subscribe({ target, mode: 'off' })
  assert.deepEqual(p.park().animals, [])
  assert.throws(() => p.ability(target), { status: 403 })
  assert.throws(() => p.sketch(target), { status: 403 })
  game.close()
  const next = open(t, path).game.forUser(id)
  assert.equal(next.library().animals.find((c) => c.id === target).mode, 'off')
  assert.deepEqual(next.park().animals, [])
  next.subscribe({ target, mode: 'follow' })
  assert.notEqual(next.ability(target).revision, rev)
})

test('A pure reader cannot claim, change, publish, chat or export as a creator', (t) => {
  const { player, game } = open(t)
  const p = player(),
    other = player()
  const before = game.feed('creator_suhan1996')
  const own = { name: '小雨', species: 'frog', color: '#ccddff' }
  for (const action of [
    () => p.ability(),
    () => p.setAbility({ reset: true }),
    () => p.updatePet(own),
    () => p.publish({ url: 'https://example.org/' }),
    () => p.listing({ listed: true }),
    () => p.sketch(),
    () => p.space({ joined: true }),
    () => p.move({ code: 'me', x: 0.5, y: 0.5 }),
    () => p.talk({ code: 'plaza', action: 'agree', target: other.id }),
  ])
    assert.throws(action, { status: 403 })
  for (const name of ['Capi', 'capi', 'Ｃａｐｉ', 'Han Su', 'suhan1996'])
    assert.throws(() => p.createAnimal({ ...own, name }), { status: 403 })
  assert.throws(() => p.createAnimal({ ...own, author: { handle: 'suhan1996' } }), { status: 400 })
  assert.throws(() => p.createAnimal({ ...own, id: 'creator_suhan1996' }), { status: 400 })
  assert.deepEqual(p.createAnimal(own), { id: p.id, ...own })
  assert.equal(p.me().hasAnimal, true)
  assert.throws(() => p.createAnimal(own), { status: 409 })
  assert.throws(() => p.updatePet({ name: 'Capi' }), { status: 403 })
  assert.deepEqual(game.feed('creator_suhan1996'), before)
  assert.equal(other.me().hasAnimal, false)
  assert.deepEqual(
    p.park().animals.map((a) => a.mine),
    [true, false],
  )
})
