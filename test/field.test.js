import assert from 'node:assert/strict'
import { test } from 'node:test'
import { field } from '../public/field.js'

function scene(count) {
  const zoo = field({
    width: 985,
    height: 925,
    drawingContext: { beginPath() {}, rect() {}, clip() {} },
    push() {},
    pop() {},
    translate() {},
    scale() {},
    noStroke() {},
    fill() {},
    circle() {},
  })
  const animals = ['Milo', 'Capybara', 'Vela', 'Yuzu'].slice(0, count).map((name, slot) => ({
    id: name,
    name,
    slot,
    mine: slot === 0,
    species: ['cat', 'capybara', 'axolotl', 'cat'][slot],
    sketch: 'function drawAnimal(p, z) { p.circle(0, 0, 10) }',
  }))
  zoo.update({ animals })
  const pets = zoo.draw({ t: 0, dt: 0 })
  let t = 0,
    frame = 0
  function advance(frames = 1) {
    for (let i = 0; i < frames; i++) {
      const dt = frame++ % 2 ? 1 / 30 : 1 / 60
      t += dt
      zoo.draw({ t, dt })
    }
  }
  return { pets, place: zoo.place, advance }
}

test('resting cats look around without walking or drifting across the canvas', () => {
  const { pets, advance } = scene(4)
  const cats = pets.filter((o) => o.pet.species === 'cat')
  const start = cats.map(({ x, y }) => ({ x, y }))
  for (let i = 0; i < 480; i++) {
    advance()
    for (const [k, cat] of cats.entries()) {
      assert.ok(Math.hypot(cat.x - start[k].x, cat.y - start[k].y) < 1)
      assert.equal(cat.walk, 0)
    }
  }
  for (const cat of cats) assert.ok(Math.hypot(cat.gaze.x, cat.gaze.y) > 0)
})

test('two drops near an edge settle without walking in place', () => {
  const { pets, place, advance } = scene(2)
  const [milo, capi] = pets
  place(milo, 120, 100)
  place(capi, 210, 110)
  advance()
  const top = capi.y
  advance(160)
  const { x, y } = milo
  for (let i = 0; i < 160; i++) {
    advance()
    assert.ok(Math.hypot(capi.x - 210, capi.y - top) < 0.01)
    assert.ok(Math.hypot(milo.x - capi.x, milo.y - capi.y) >= (milo.size + capi.size) / 2)
    assert.ok(Math.hypot(milo.x - x, milo.y - y) < 0.01, 'Milo should stay put after making room')
    assert.ok(milo.walk < 0.001, 'A stationary animal should stop walking')
  }
})

test('a wandering animal moves smoothly when another takes its usual spot', () => {
  const { pets, place, advance } = scene(4)
  const [, , vela, yuzu] = pets
  place(yuzu, 394, 370)
  advance(160)
  for (let i = 0; i < 320; i++) {
    const { x, y } = vela
    advance()
    assert.ok(Math.hypot(yuzu.x - 394, yuzu.y - 370) < 0.01)
    assert.ok(Math.hypot(vela.x - yuzu.x, vela.y - yuzu.y) >= (vela.size + yuzu.size) / 2)
    assert.ok(Math.hypot(vela.x - x, vela.y - y) < 1, 'Vela should only drift at idle speed')
    assert.ok(vela.walk < 0.001)
  }
})
