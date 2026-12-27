import { test } from 'node:test'
import assert from 'node:assert/strict'
import { edition } from '../public/edition.js'
import {
  adoptions,
  localAnimal,
  localSubscriptions,
  starterAnimal,
  starterChoices,
  templates,
  upgradeStarter,
} from '../public/starter.js'
import { legacyOptOut, readAnimals } from '../public/client.js'
import { validateDesign } from '../public/design.js'

test('each personal starter is a valid editable design with its own name and no Library identity', () => {
  const options = starterChoices(starterAnimal)
  assert.deepEqual(new Set(options.map((a) => a.species)), new Set(templates.map((t) => t.species)))
  assert.equal(new Set(options.map((a) => a.name)).size, templates.length)
  for (const animal of options) {
    assert.deepEqual(validateDesign(animal), animal)
    assert.deepEqual(starterChoices(animal), options)
  }
  assert.deepEqual(
    options.find((a) => a.species === 'cat'),
    starterAnimal,
  )
  assert.notEqual(options.find((a) => a.species === 'capybara').color, '#d9975e')
})

test('only untouched starters take the next model’s suggested name', () => {
  for (const change of [{ name: '月亮' }, { color: '#8ebcad' }, { sketch: 'function drawAnimal(p,z){}' }]) {
    const pet = { ...starterAnimal, ...change }
    assert.ok(starterChoices(pet).every((model) => model.name === pet.name && !model.sketch))
  }
})

test('only an untouched personal Milo gets the British blue coat', () => {
  const old = Object.freeze({ name: 'Milo', species: 'cat', color: '#484bf4' })
  assert.deepEqual(upgradeStarter(old, starterAnimal), starterAnimal)
  assert.equal(upgradeStarter(starterAnimal, starterAnimal), starterAnimal)
  for (const edit of [{ name: 'Echo' }, { species: 'dog' }, { color: '#ffa916' }, { sketch: 'custom' }]) {
    const pet = { ...old, ...edit }
    assert.equal(upgradeStarter(pet, starterAnimal), pet)
  }
})

test('upgrading an older browser-only opt-out respects a changed user or existing folder subscriptions', () => {
  const old = { pet: starterAnimal, subscriptions: {} }
  const initial = { creator_suhan1996: 'follow' }
  assert.equal(legacyOptOut(old, initial, starterAnimal), true)
  assert.equal(legacyOptOut(old, { creator_suhan1996: 'adopt' }, starterAnimal), true)
  assert.equal(legacyOptOut({ ...old, subscriptions: initial }, initial, starterAnimal), false)
  assert.equal(legacyOptOut({ ...old, folderSubscriptions: true }, initial, starterAnimal), false)
  assert.equal(legacyOptOut(old, initial, { ...starterAnimal, name: 'Echo' }), false)
  assert.equal(legacyOptOut(old, {}, starterAnimal), false)
  assert.equal(legacyOptOut(old, { ...initial, creator_other: 'adopt' }, starterAnimal), false)
})

test('legacy follows become adoptions without reviving opt-outs or changing the input file', () => {
  const old = Object.freeze({
    creator_suhan1996: 'follow',
    creator_fox: 'follow',
    creator_cat: 'adopt',
    creator_dog: 'off',
  })
  const expected = { creator_suhan1996: 'adopt', creator_fox: 'adopt', creator_cat: 'adopt' }
  assert.deepEqual(adoptions(old), expected)
  assert.deepEqual(adoptions(expected), expected)
  assert.deepEqual(adoptions({}), {})
  assert.equal(localSubscriptions(old), 'window.zooSubscriptions = ' + JSON.stringify(expected) + '\n')
})

test('an offline edition transfers only the animal’s data, never script or private state', async () => {
  const js = edition([{ ...starterAnimal, secret: 'not exported', prompt: 'not exported' }])
  assert.match(js, /function setup\(\)/)
  assert.match(js, /function draw\(\)/)
  assert.doesNotMatch(js, /secret|not exported/)
  const [pet] = await readAnimals(new Blob([js + '\nthrow Error("must never execute")']))
  assert.deepEqual(pet, { ...starterAnimal, level: 1 })
  for (const data of [
    [],
    [pet, pet],
    [{ ...pet, js: 'fn()' }],
    [{ ...pet, name: '<script>' }],
    [{ ...pet, level: -1 }],
  ]) {
    await assert.rejects(readAnimals(new Blob(['// ZOO/1 ' + JSON.stringify(data)])))
  }
  assert.equal(templates.length, 12)
  assert.doesNotMatch(localAnimal({ ...pet, access: 'not exported' }), /access|not exported/)
})
