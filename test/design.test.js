import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  chatPrompt,
  designPreview,
  designURL,
  editPrompt,
  offlinePrompt,
  readDesign,
  readReply,
  starterPrompt,
  validateDesign,
} from '../public/design.js'
import { starterAnimal } from '../public/starter.js'

test('chat, web and local edits reuse the in-app preview with a link fallback', () => {
  const folder = editPrompt(starterAnimal, { viewer: 'http://127.0.0.1:4999' })
  for (const prompt of [chatPrompt(), editPrompt(starterAnimal), folder]) {
    assert.match(prompt, /this AI app’s built-in browser or preview/)
    assert.match(prompt, /Reuse my Zoo tab/)
    assert.match(prompt, /If unavailable, send a clickable Markdown link/)
    assert.match(prompt, /Don’t launch an external browser/)
    assert.doesNotMatch(prompt, /reply in text only/i)
    assert.match(prompt, /Only I save/)
  }
  assert.match(folder, /use the exact local URL it prints/)
  assert.match(folder, /If Node\.js 24 is unavailable, open the bundled Zoo\.html/)
  assert.match(folder, /Don’t install or upgrade anything/)
  assert.doesNotMatch(folder, /zoo\.voce\.chat|viewer\.html/)
})

test('Edit carries only the personal drawing into chat', () => {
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
  for (const options of [{ viewer: 'https://zoo.voce.chat' }, {}]) {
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

test('web edits stay in the same web Zoo without launching a local service', () => {
  for (const viewer of [undefined, 'https://zoo.voce.chat', 'https://zoo-mcp-library.vercel.app']) {
    const text = editPrompt(starterAnimal, { viewer })
    assert.ok(text.includes((viewer ?? 'https://zoo.voce.chat') + '/preview.html#design=1'))
    assert.doesNotMatch(text, /viewer\.html|node |127\.0\.0\.1|localhost|start\.(en|zh)\.md/i)
  }
})

test('both file edits target the open Zoo tab without copying its path or starting a server', (t) => {
  globalThis.location = new URL('file:///private-path/Zoo.html')
  t.after(() => delete globalThis.location)
  for (const prompt of [offlinePrompt(starterAnimal), starterPrompt(starterAnimal)]) {
    assert.match(prompt, /open Zoo\.html tab/)
    assert.match(prompt, /Keep the original/)
    assert.match(prompt, /#design=1/)
    assert.match(prompt, /one JSON code block.*Paste reply/)
    assert.doesNotMatch(prompt, /private-path|file:|https?:|localhost|node |127\.0\.0\.1/i)
    assert.deepEqual(JSON.parse(prompt.split('\n').at(-1)), starterAnimal)
  }
})

test('compact in-chat previews retain the private save without copying it into an edit prompt', (t) => {
  globalThis.document = { querySelector: (selector) => selector === 'main[data-zoo-chat]' }
  t.after(() => delete globalThis.document)
  const pet = {
    ...starterAnimal,
    ability: { prompt: 'private words' },
    subscriptions: { creator_hidden: 'adopt' },
  }
  for (const prompt of [offlinePrompt(pet), starterPrompt(pet)]) {
    assert.match(prompt, /id="zoo-design"/)
    assert.match(prompt, /interactive Zoo in this chat/)
    assert.match(prompt, /Keep the original app and save intact/)
    assert.ok(prompt.includes('\\u003c'))
    assert.match(prompt, /one JSON code block.*Paste reply/)
    assert.doesNotMatch(prompt, /creator_hidden|private words|subscriptions|http:/)
    assert.deepEqual(JSON.parse(prompt.split('\n').at(-1)), starterAnimal)
  }
})

test('folder edit prompts point to the local files and keep the drawing off the clipboard', () => {
  const pet = { ...starterAnimal, sketch: 'function drawAnimal(p,z){p.circle(0,0,44)}' }
  const text = editPrompt(pet, { viewer: 'http://127.0.0.1:4999' })
  assert.match(text, /node edit\.mjs show/)
  assert.ok(text.includes('node edit.mjs preview http://127.0.0.1:4999/'))
  assert.doesNotMatch(text, /Milo|drawAnimal|#8297b1|https:|design_animal/)
})

test('a local draft cannot be opened against a different saved revision or a hosted viewer', () => {
  const hash = '#design=1&name=Rumi&revision=first'
  assert.deepEqual(readDesign(hash, '"first"'), { name: 'Rumi' })
  assert.throws(() => readDesign(hash, '"second"'), /Animal changed/)
  assert.throws(() => readDesign(hash), /Animal changed/)
  assert.throws(() => readDesign(hash + '&revision=first', '"first"'))
})

test('successive ChatGPT links apply the edited fields against the same original animal', () => {
  const original = { name: 'Juniper', species: 'rabbit', color: '#c499de' }
  const mint = { ...original, color: '#98ff98' }
  const preview = (fields) => {
    const link = new URL('https://zoo.voce.chat/viewer.html?utm_source=chatgpt.com#design=1&' + fields)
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

test('an offline edit carries only the personal drawing and accepts data without visiting links', () => {
  const pet = { ...starterAnimal, id: 'mine', author: 'private', ability: { line: 'private' } }
  const text = offlinePrompt(pet)
  assert.deepEqual(JSON.parse(text.split('\n').at(-1)), starterAnimal)
  assert.doesNotMatch(text, /https?:|private|zoo_(web|mcp|hook|feed)_|node edit/)
  assert.throws(() => offlinePrompt({ ...pet, id: 'creator_suhan1996' }))
  const draft = { name: '小满', species: 'fox', color: '#91d9bd' }
  for (const reply of [
    JSON.stringify(draft),
    '```json\n' + JSON.stringify(draft) + '\n```',
    designURL('https://zoo.voce.chat', draft),
  ])
    assert.deepEqual(readReply(reply), draft)
  for (const bad of [
    null,
    'null',
    'undefined',
    '{"__proto__":{},"color":"fdbadc"}',
    '{"name":"Han Su"}',
    '{"species":"fox","adopt":true}',
    '{"sketch":"alert(1)"}',
    '{"name":"Pip"}' + ' '.repeat(26000),
    'https://zoo.voce.chat.evil.example/viewer.html#design=1&color=444444',
    'https://zoo.voce.chat/mcp#design=1&name=OK',
    'javascript:alert(1)',
    'https://zoo.voce.chat/viewer.html#design=1&name=Pip&name=Other',
  ])
    assert.throws(() => readReply(bad))
})

test('the shared start URL carries a new animal or just a name, keeping the original artwork', () => {
  const pet = { ...starterAnimal, sketch: 'function drawAnimal(p,z){p.circle(0,0,60)}' }
  const rename = readReply('https://zoo.voce.chat/start#design=1&name=Bunny')
  const bunny = designPreview(pet, rename)
  assert.deepEqual(bunny, { ...pet, name: 'Bunny' })
  assert.deepEqual(designPreview(bunny, { color: '#ffaacc' }), { ...bunny, color: '#ffaacc' })
  assert.deepEqual(readReply('https://zoo.voce.chat/start#design=1&species=fox&color=91d9bd&name=Pip'), {
    name: 'Pip',
    color: '#91d9bd',
    species: 'fox',
  })
})

test('AI replies with a custom sketch can be copied as one block, edited and renamed on the same base', () => {
  const animal = {
    name: '云朵',
    species: 'axolotl',
    color: '#dcbfa1',
    sketch: 'function drawAnimal(p,z){p.fill(z.color);p.ellipse(z.gazeX,2*p.sin(z.t),60,50)}',
  }
  const code = '```json\n' + JSON.stringify(animal) + '\n```'
  const draft = readReply('预览\n' + code + '\n保留了动画。')
  const revision = designPreview(draft, readReply('{"name":"云","species":"axolotl","color":"77BBff"}'))
  assert.deepEqual(revision, { ...animal, name: '云', color: '#77bbff' })
  assert.equal(designPreview(revision, { species: 'dog' }).sketch, undefined)
  const prompt = editPrompt(revision)
  assert.match(prompt, /drawAnimal.*z.gazeX/)
  assert.match(prompt, /Paste reply/)
  assert.doesNotMatch(prompt, /https?:|#design=/)
  for (const route of ['preview.html', 'start', 'viewer.html']) {
    const url = 'https://zoo.voce.chat/' + route + '#design=1&' + new URLSearchParams(animal)
    assert.deepEqual(readReply('[预览](' + url + ')'), animal)
  }
  assert.throws(() => readReply(code + '\n' + code))
  assert.throws(() => readReply('test\n```json\n{"name":"Test","subscriptions":{}}\n```'))
})
