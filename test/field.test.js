import assert from 'node:assert/strict'
import { test } from 'node:test'
import { field } from '../public/field.js'
import { gazeFor } from '../public/animals.js'

function scene(count, storage) {
  const canvas = {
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
  }
  const zoo = field(canvas, storage)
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
  return { pets, place: zoo.place, advance, canvas, zoo, animals }
}

test('opening and closing the complete prompt keeps both animals visible with reduced motion', () => {
  const { zoo } = scene(2)
  const env = { t: 0, dt: 0, still: true }
  for (const top of [220, 46, 220]) {
    const row = { count: 8, top, height: 172 }
    const pets = zoo.draw(env, 390, 844, row)
    for (const pet of pets) assert.ok(Math.abs(pet.y - (top + row.height / 2)) < 6)
  }
})

test('the homepage row uses the local grid size, spacing, drift and gaze', () => {
  const { zoo, animals } = scene(2)
  const full = scene(2).zoo
  full.update({
    animals: Array.from({ length: 8 }, (_, slot) => ({ ...animals[slot % 2], id: String(slot), slot })),
  })
  const row = { count: 8, top: 140, height: 270 }
  for (let frame = 0; frame < 90; frame++) {
    const state = { t: frame / 45, dt: 1 / 45 }
    const grid = full.draw(state, 834, 925)
    const pair = zoo.draw(state, 834, 925, row)
    assert.equal(pair.length, 2)
    assert.equal(pair[1].tx - pair[0].tx, 278)
    for (const i of [0, 1]) {
      const a = pair[i],
        b = grid[i]
      assert.equal(a.size, b.size)
      assert.ok(Math.abs(a.x - a.tx - (b.x - b.tx)) < 0.001)
      assert.ok(Math.abs(a.y - a.ty - (b.y - b.ty)) < 0.001)
      assert.deepEqual(a.gaze, b.gaze)
    }
  }
})

test('a reduced-motion row reaches the local resting gaze in its first frame', () => {
  const { zoo } = scene(2)
  const row = { count: 8, top: 140, height: 270 }
  const pets = zoo.draw({ t: 0, dt: 0, still: true }, 834, 925, row)
  for (const { pet, size, gaze } of pets) assert.deepEqual(gaze, gazeFor(pet, null, null, size, 0))
})

test('drops survive resize, reordering and a fresh canvas without saving the automatic layout', () => {
  const data = new Map()
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  const first = scene(4, storage)
  first.advance(12)
  assert.equal(data.size, 0)
  first.place(first.pets[2], 640, 320)
  assert.equal(data.size, 1)
  const [key, text] = [...data][0]
  assert.deepEqual(Object.keys(JSON.parse(text)).sort(), ['order', 'x', 'y'])
  const second = scene(4, storage)
  const { animals, zoo, canvas, pets } = second
  zoo.update({ animals: animals.map((a, i) => ({ ...a, slot: 3 - i, name: 'New ' + i })) })
  canvas.width *= 1.5
  canvas.height = 2 * (canvas.height - 152) + 152
  second.advance()
  assert.ok(Math.hypot(pets[2].x - 960, pets[2].y - (76 + (320 - 76) * 2)) < 1)
  assert.equal(data.get(key), text)
  second.place(pets[0], 960, pets[2].y)
  first.zoo.sync([...data.keys()][1])
  first.advance(180)
  const reloaded = scene(4, storage)
  assert.ok(Math.hypot(reloaded.pets[0].x - 640, reloaded.pets[0].y - 320) < 1)
  for (const i of [0, 2]) {
    const { x, y } = first.pets[i]
    assert.ok(Math.hypot(x - reloaded.pets[i].x, y - reloaded.pets[i].y) < 1)
  }
})

test('unusable saved positions and full storage still allow dragging in the current view', () => {
  for (const bad of ['broken', '{"x":2,"y":0.2,"order":1}', '{"x":0.2,"y":0.6,"order":"no"}']) {
    const storage = {
      getItem: () => bad,
      setItem() {
        throw Error('full')
      },
    }
    const { pets, place, advance } = scene(2, storage)
    assert.equal(pets[0].position, undefined)
    assert.equal(place(pets[0], 560, 425), false)
    advance()
    assert.ok(Math.hypot(pets[0].x - 560, pets[0].y - 425) < 1)
  }
})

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
