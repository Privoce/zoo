import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createPortable,
  embeddedPortable,
  parsePortable,
  portableLimit,
  restorePortable,
} from '../public/portable.js'
import { starterAnimal } from '../public/starter.js'

const pet = {
  name: '小白',
  species: 'rabbit',
  color: '#f2afda',
  sketch: 'function drawAnimal(p,z){ p.fill(z.color); p.circle(0,0,50+z.joy) }',
}
const friend = 'creator_zoo-yuzu'
const visitor = { name: 'Fern', species: 'deer', color: '#123456', id: 'local_' + crypto.randomUUID(), level: 4 }
const ability = { trigger: 'manual', prompt: 'Suggest a topic to learn.', line: 'Try a little sketch.' }
const state = { pet, subscriptions: { [friend]: 'adopt' }, imports: [visitor], ability }
const preferences = { language: 'zh', sound: true }
const spot = { x: 0.1, y: 0.9, order: 35 }
const position = (id) => 'zoo:position:v1:' + id
const json = JSON.stringify
const complete = { version: 1, ...state, preferences, positions: { mine: spot }, agents: {} }

function device(items = {}) {
  const values = new Map(Object.entries(items))
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  }
  return { storage, values }
}

test('portable data round trips sketches, imported animals, opt-outs, stable IDs and normalized positions', () => {
  const { storage } = device({
    [position('mine')]: json(spot),
    [position(friend)]: json({ x: 1, y: 0, order: 999 }),
    [position(visitor.id)]: json(spot),
    [position('creator_elsewhere')]: json(spot),
    'zoo:catalog:v1': 'private',
    'zoo:authorship:v1': 'zoo_edit_private',
  })
  const copy = createPortable({
    state: { ...state, feedKey: 'private', folderSubscriptions: true },
    storage,
    ...preferences,
  })
  assert.deepEqual(copy, {
    ...complete,
    positions: { mine: spot, [friend]: { x: 1, y: 0, order: 999 }, [visitor.id]: spot },
  })
  assert.doesNotMatch(json(copy), /private|catalog|authorship|folderSubscriptions|creator_elsewhere/)
  const next = device({ [position('creator_suhan1996')]: json(spot), 'zoo:authorship:v1': 'private' })
  const previous = { pet: starterAnimal, subscriptions: { creator_suhan1996: 'adopt' }, imports: [] }
  const loaded = restorePortable(parsePortable(json(copy)), { storage: next.storage, previous })
  assert.deepEqual(loaded, state)
  assert.deepEqual(JSON.parse(next.storage.getItem('zoo:local:v1')), state)
  assert.equal(next.storage.getItem(position('creator_suhan1996')), null)
  assert.equal(next.storage.getItem('zoo:sound'), 'on')
  assert.equal(next.storage.getItem('zoo:authorship:v1'), 'private')
  assert.deepEqual(createPortable({ state: loaded, storage: next.storage, ...preferences }), copy)
})

test('agent preferences, memory, schedule references and history travel without granting host access', () => {
  const { storage } = device()
  const record = {
    revision: json([friend, ability]),
    definition: ability,
    enabled: true,
    allowHost: true,
    trigger: 'idle',
    memory: 'I draw on Sundays.',
    schedule: 'Sunday sketch reminder',
    history: [{ at: 1700000000000, event: 'manual', source: 'host', text: 'Draw an apple.' }],
  }
  const loaded = restorePortable({ ...complete, agents: { [friend]: record } }, { storage })
  const { agents } = createPortable({ state: loaded, storage, ...preferences })
  const saved = agents[friend]
  assert.equal(saved.enabled, true)
  assert.equal(saved.allowHost, false)
  assert.equal(saved.memory, record.memory)
  assert.equal(saved.schedule, record.schedule)
  assert.deepEqual(saved.history, record.history)
  assert.equal(saved.trigger, record.trigger)
  assert.deepEqual(saved.definition, record.definition)
  const partial = { ...complete, subscriptions: {}, positions: {} }
  restorePortable(partial, { storage, previous: loaded })
  assert.deepEqual(createPortable({ state: loaded, storage, ...preferences }).agents, {})
  assert.equal(storage.getItem(position('mine')), null)
})

test('old editable JSON migrates once, retaining deliberately empty adoptions and custom artwork', () => {
  const legacy = parsePortable(json({ pet, subscriptions: { [friend]: 'follow' } }))
  assert.equal(legacy.version, 1)
  assert.equal(legacy.preferences.sound, false)
  assert.deepEqual(legacy.subscriptions, state.subscriptions)
  assert.deepEqual(legacy.pet, pet)
  assert.deepEqual(legacy.imports, [])
  assert.deepEqual(parsePortable(json(state)).ability, ability)
  const old = { ...starterAnimal, color: '#484bf4' }
  const migrated = parsePortable(json({ pet: old, subscriptions: {} }))
  assert.deepEqual(migrated.subscriptions, {})
  assert.deepEqual(migrated.pet, starterAnimal)
  const { storage } = device({ 'zoo:sound': 'on' })
  restorePortable(migrated, { storage })
  assert.equal(storage.getItem('zoo:sound'), 'off')
  assert.deepEqual(parsePortable(json({ ...complete, pet: old })).pet, old)
})

test('chat preview reads exactly one private inert payload, leaving ordinary downloads untouched', () => {
  const block = { textContent: json(complete), hasAttribute: () => false }
  const doc = (chat, ...blocks) => ({
    querySelector: (query) => chat && query === 'main[data-zoo-chat]',
    querySelectorAll: (query) => (query === 'script#zoo-state[type="application/json"]' ? blocks : []),
  })
  assert.equal(embeddedPortable(doc(false, block)), undefined)
  assert.equal(embeddedPortable(doc(true)), undefined)
  assert.deepEqual(embeddedPortable(doc(true, block)), complete)
  assert.throws(() => embeddedPortable(doc(true, block, block)))
  assert.throws(() => embeddedPortable(doc(true, { ...block, hasAttribute: () => true })))
  assert.throws(() => embeddedPortable(doc(true, { ...block, textContent: '{' })))
})

test('untrusted files cannot import credentials, executable drawings, unrelated records or unbounded data', () => {
  for (const raw of [
    undefined,
    '',
    'null',
    '[]',
    '{',
    'window.zooPet = {}',
    ' '.repeat(portableLimit) + json(complete),
  ])
    assert.throws(() => parsePortable(raw))
  for (const patch of [
    { version: 99 },
    { version: '1' },
    { version: undefined },
    { accessToken: 'private' },
    { pet: { ...pet, name: 'Capybara' } },
    { pet: { ...pet, author: 'fake' } },
    { pet: { ...pet, sketch: 'function drawAnimal(p,z){window.open("https://example.org")}' } },
    { pet: { ...pet, sketch: pet.sketch + ' // zoo_feed_private' } },
    { subscriptions: { mine: 'adopt' } },
    { subscriptions: { [friend]: 'publish' } },
    { subscriptions: Object.fromEntries(Array.from({ length: 513 }, (_, i) => ['creator_a' + i, 'adopt'])) },
    { imports: [visitor, visitor] },
    { imports: [{ ...visitor, id: friend }] },
    { imports: [{ ...visitor, level: -1 }] },
    { imports: Array.from({ length: 7 }, () => ({ ...visitor, id: 'local_' + crypto.randomUUID() })) },
    { preferences: { ...preferences, language: 'es' } },
    { preferences: { ...preferences, sound: 1 } },
    { preferences: { ...preferences, credential: 'private' } },
    { positions: { creator_nobody: spot } },
    { positions: { mine: { ...spot, x: 1.1 } } },
    { positions: { mine: { ...spot, order: 0 } } },
    { positions: JSON.parse('{"__proto__":{}}') },
    { ability: { ...ability, trigger: 'always' } },
    { ability: { ...ability, prompt: 'zoo_edit_private' } },
    { ability: { ...ability, permissions: ['all'] } },
    { agents: { creator_alien: {} } },
    { agents: { [friend]: { enabled: true, password: 'private' } } },
  ])
    assert.throws(() => parsePortable(json({ ...complete, ...patch })), json(patch).slice(0, 90))
})

test('a rejected import or a storage failure leaves the entire earlier Zoo intact', () => {
  const previous = { pet: starterAnimal, subscriptions: { creator_suhan1996: 'adopt' }, imports: [] }
  const { storage, values } = device({
    'zoo:local:v1': json(previous),
    'zoo:sound': 'off',
    [position('creator_suhan1996')]: json(spot),
    [position('mine')]: json({ ...spot, y: 0 }),
    unrelated: 'saved',
  })
  const before = new Map(values)
  assert.throws(() => restorePortable({ ...complete, version: 2 }, { storage, previous }))
  assert.deepEqual(values, before)
  const write = storage.setItem
  storage.setItem = (key, value) => {
    if (key === 'zoo:local:v1') throw Error('quota')
    write(key, value)
  }
  assert.throws(() => restorePortable(complete, { storage, previous }), /quota/)
  assert.deepEqual(values, before)
})
