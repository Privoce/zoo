import assert from 'node:assert/strict'
import { test } from 'node:test'
import { standaloneData } from '../public/client.js'
import { starterAnimal } from '../public/starter.js'

const pet = {
  name: '小白',
  species: 'rabbit',
  color: '#abcdef',
  sketch: 'function drawAnimal(p,z){p.fill(z.color);p.circle(0,0,58)}',
}
const subscriptions = { creator_suhan1996: 'follow', 'creator_zoo-yuzu': 'adopt' }

test('the editable JSON keeps UTF-8 artwork, old adoptions and explicit opt-outs', () => {
  assert.deepEqual(standaloneData(JSON.stringify({ pet, subscriptions })), {
    pet,
    subscriptions: { creator_suhan1996: 'adopt', 'creator_zoo-yuzu': 'adopt' },
  })
  const old = { ...starterAnimal, color: '#484bf4' }
  assert.deepEqual(standaloneData(JSON.stringify({ pet: old, subscriptions: {} })), {
    pet: starterAnimal,
    subscriptions: {},
  })
})

test('damaged or untrusted JSON cannot inject state or executable code', () => {
  for (const text of [
    undefined,
    '',
    '{',
    'window.zooPet = {}',
    ' '.repeat(131073) + JSON.stringify({ pet, subscriptions }),
  ]) {
    assert.equal(standaloneData(text), undefined)
  }
  for (const data of [
    null,
    { pet },
    { pet, subscriptions, imports: [] },
    { pet, subscriptions: [] },
    { pet, subscriptions: { creator_suhan1996: 'publish' } },
    { pet, subscriptions: { unknown: 'adopt' } },
    ...[
      { id: 'creator_suhan1996' },
      { name: 'Han Su' },
      { name: '' },
      { species: 'constructor' },
      { color: 'red' },
      { sketch: 'function drawAnimal(p,z){window.open("https://example.org")}' },
    ].map((patch) => ({ pet: { ...pet, ...patch }, subscriptions })),
  ]) {
    assert.equal(standaloneData(JSON.stringify(data)), undefined)
  }
})
