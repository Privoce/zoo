import { test } from 'node:test'
import assert from 'node:assert/strict'
import { designPreview, designURL, editPrompt, readDesign, validateDesign } from '../public/design.js'
import { starterAnimal } from '../public/starter.js'

test('Edit carries only the personal drawing into chat, including across a fresh widget', () => {
  const pet = {
    id: 'mine',
    name: '银河',
    species: 'fox',
    color: '#e88936',
    sketch:
      'function drawAnimal(p,z) { /* personal notes */ p.fill(z.color); p.circle(0,0,50) } // zoo_feed_private',
    ability: { prompt: 'private' },
    subscriptions: ['creator_suhan1996'],
    author: { email: 'private@example.com' },
  }
  for (const options of [{ inChat: true }, {}, { viewer: 'http://127.0.0.1:4328' }]) {
    const prompt = editPrompt(pet, options)
    assert.doesNotMatch(prompt, /personal notes|private|creator_|submit_character|share_link|subscriptions/)
    const current = JSON.parse(prompt.split('\n').at(-1))
    assert.deepEqual(Object.keys(current).sort(), ['color', 'name', 'sketch', 'species'])
    assert.equal(current.name, pet.name)
    assert.match(current.sketch, /p\.fill\(z.color\)/)
    const next = validateDesign({ ...current, color: '#b7a4df' })
    assert.deepEqual(designPreview(starterAnimal, next), { ...current, color: '#b7a4df' })
  }
  assert.throws(() => editPrompt({ ...pet, id: 'creator_other' }))
  assert.throws(() =>
    editPrompt({ ...pet, sketch: 'function drawAnimal(p,z){let zoo_feed_private=1;p.circle(0,0,50)}' }),
  )
})

test('successive ChatGPT links apply the edited fields against the same original animal', () => {
  const original = { name: 'Juniper', species: 'rabbit', color: '#c499de' }
  const mint = { ...original, color: '#98ff98' }
  const preview = (fields) => {
    const link = new URL(
      'https://zoo-mcp-library.vercel.app/viewer.html?utm_source=chatgpt.com#design=1&' + fields,
    )
    return designPreview(original, readDesign(link.hash))
  }
  assert.deepEqual(preview('color=98FF98'), { ...mint, sketch: undefined })
  assert.deepEqual(preview('color=98FF98&name=Clover'), { ...mint, name: 'Clover', sketch: undefined })
  assert.deepEqual(preview('name=Clover&color=98FF98&species=fox'), {
    ...mint,
    name: 'Clover',
    species: 'fox',
    sketch: undefined,
  })
})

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
