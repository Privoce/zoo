import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame } from '../src/game.js'

test('Solo p5 export only carries the owner’s appearance, with the legacy header format', (t) => {
  const game = createGame(':memory:', 'http://127.0.0.1')
  t.after(() => game.close())
  const owner = game.forUser(game.register().id)
  const other = game.forUser(game.register().id)
  const look = { name: '小雨', species: 'cat', color: '#fecc55' }
  owner.createAnimal(look)
  other.createAnimal({ name: '风', species: 'cat', color: '#00aaff' })
  const code = owner.sketch()
  assert.match(code, /function setup\(\)/)
  assert.match(code, /function draw\(\)/)
  assert.doesNotMatch(code, /zoo_(hook|web|mcp)_|secret|inviteCode/)
  const animals = JSON.parse(code.split('\n')[0].slice('// ZOO/1 '.length))
  assert.deepEqual(animals, [{ ...look, level: 1 }])
  const item = other.importPet(animals)
  owner.updatePet({ name: '新名字' })
  const copy = other.park().animals.find((p) => p.id === item.id)
  assert.equal(copy.name, '小雨')
  assert.equal(copy.kind, 'imported')
  assert.equal(copy.mine, false)
  assert.equal(owner.park().animals.length, 2)
  for (const p of [other, owner]) p.space({ joined: true })
  assert.equal(owner.park({ code: 'plaza' }).animals.length, 2)
  assert.throws(() => owner.removePet({ target: copy.id }), { status: 404 })
  other.removePet({ target: copy.id })
  assert.equal(other.park().animals.length, 2)
})

test('Import accepts one data record, never scripts, live grants or pairs', (t) => {
  const game = createGame(':memory:', 'http://127.0.0.1')
  t.after(() => game.close())
  const user = game.forUser(game.register().id)
  const shape = { name: '小雨', species: 'cat', color: '#fecc55' }
  for (const data of [
    [],
    [shape, shape],
    [{ ...shape, js: 'fn()' }],
    [{ ...shape, id: 'abc' }],
    [{ ...shape, name: '<script>' }],
    [{ ...shape, level: -1 }],
  ]) {
    assert.throws(() => user.importPet(data), { status: 400 })
  }
  for (let n = 0; n < 6; n++) user.importPet([shape])
  assert.throws(() => user.importPet([shape]), { status: 409 })
  assert.equal(user.park().animals.length, 7)
})
