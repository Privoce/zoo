import { test } from 'node:test'
import assert from 'node:assert/strict'
import { edition } from '../public/edition.js'
import { adoptions, localAnimal, localSubscriptions, starterAnimal, templates } from '../public/starter.js'
import { legacyOptOut, readAnimals } from '../public/client.js'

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
