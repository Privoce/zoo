import { test } from 'node:test'
import assert from 'node:assert/strict'
import { designPreview, designURL, readDesign, validateDesign } from '../public/design.js'
import { starterAnimal } from '../public/starter.js'

test('a draft link carries only local appearance data and preserves a hand-drawn animal on later edits', () => {
  const patch = {
    name: '白 茶',
    species: 'rabbit',
    sketch: 'function drawAnimal(p,z){p.fill(z.color);p.circle(1+z.gazeX,1,58)}',
    color: '#91d9bd',
  }
  const link = new URL(designURL('https://zoo.example.org', patch))
  assert.equal(link.search, '')
  assert.deepEqual(readDesign(link.hash), patch)
  const pet = designPreview(starterAnimal, patch)
  assert.deepEqual(pet, patch)
  const renamed = designPreview(pet, readDesign('#design=1&name=Rae'))
  assert.deepEqual(renamed, { ...pet, name: 'Rae' })
  assert.equal(designPreview(renamed, { species: 'dog' }).sketch, undefined)
  assert.equal(designPreview(renamed, { species: 'dog' }).color, '#eeaa2d')
  assert.equal(starterAnimal.name, 'Milo')
})

test('links cannot change the owner, run scripts, or silently select conflicting fields', () => {
  for (const fields of [
    '',
    'name=Capybara',
    'name=Han+Su',
    'name=Rae&name=May',
    'name=Rae&target=creator_suhan1996',
    'name=Rae&save=1',
    'sketch=alert(1)',
    'species=constructor',
    'color=12345678',
    '__proto__=x',
    'name=' + 'x'.repeat(26000),
  ])
    assert.throws(() => readDesign('#design=1&' + fields))
  for (const data of [null, [], { color: false }, { name: 'Pip', publish: true }])
    assert.throws(() => validateDesign(data))
})
