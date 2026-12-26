import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gazeFor, species } from '../public/animals.js'

test('nearby gaze follows the pointer, fades continuously and stops at the idle gaze', () => {
  for (const [key, [, , name]] of Object.entries(species)) {
    const pet = { name, species: key }
    for (const size of [32, 118, 390]) {
      const look = (dx, dy) => gazeFor(pet, dx, dy, size, 3)
      const idle = look(null, null)
      assert.equal(idle.attention, 0)
      assert.deepEqual(look(size * 2, size * 2), idle)
      assert.deepEqual(look(-size * 2, 0), idle)
      assert.notDeepEqual(gazeFor(pet, null, null, size, 5), idle)
      assert.ok(look(-size / 2, 0).x < -0.8)
      assert.ok(look(0, size / 2).y > 0.8)
      assert.equal(look(size / 2, 0).attention, 1)
      let last = 1
      for (let i = 50; i <= 200; i++) {
        const r = (size * i) / 100
        const { x, y, attention } = look(r, 0)
        assert.ok(attention <= last && attention >= 0 && last - attention < 0.05)
        assert.equal(look(0, -r).attention, attention)
        assert.ok(Math.hypot(x, y) <= 1)
        last = attention
      }
      assert.equal(last, 0)
    }
  }
})

test('animals of one species notice different distances, consistently across slots and installs', () => {
  const cats = ['Milo', 'Yuzu', 'Sumi'].map((name) => ({ name, species: 'cat' }))
  const attention = cats.map((cat) => gazeFor(cat, 120, 0, 120, 0).attention)
  assert.equal(new Set(attention).size, cats.length)
  assert.ok(Math.max(...attention) - Math.min(...attention) > 0.3)
  for (const cat of cats) {
    const moved = { ...cat, slot: 8, id: 'imported', mine: true }
    assert.deepEqual(gazeFor(cat, 40, 80, 100, 4), gazeFor(moved, 40, 80, 100, 4))
  }
})
