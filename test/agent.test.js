import assert from 'node:assert/strict'
import { test } from 'node:test'
import { companions, agentRecords, restoreAgents, validateAgents, validateAbility } from '../public/companion.js'
import { chatAbility } from '../public/agent-panel.js'
import { capiId, template } from '../public/abilities.js'

const animal = { id: 'creator_zoo-yuzu', name: 'Yuzu', revision: 'original' }
const definition = {
  trigger: 'arrival',
  prompt: 'Suggest a topic.',
  line: 'Try origami.',
  personality: 'Curious',
}
const skill = { ...definition, revision: animal.revision }
const fallback = { text: skill.line, generated: false, source: 'fallback' }
const snapshot = (a = animal, posts = []) => ({
  me: { pet: { id: 'mine' } },
  language: 'en',
  library: { animals: a ? [a] : [], posts },
})
function setup() {
  const values = new Map()
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  }
  let time = 0
  const hosts = [],
    messages = [],
    devices = []
  const open = (config = {}) =>
    companions({
      storage,
      clock: () => time,
      show: (pet, result) => messages.push({ id: pet.id, ...result }),
      generate: (input) => {
        devices.push(input)
        return fallback
      },
      host: {
        runAbility: (request) => {
          hosts.push(request)
          return { text: 'Try paper folding.' }
        },
      },
      ...config,
    })
  return { storage, hosts, messages, devices, open, advance: (ms) => (time += ms) }
}

test('a copy for chat contains only the requested topic, personality and permission hints', () => {
  const request = chatAbility(animal.name, {
    ...skill,
    permissions: ['web_search'],
    memory: 'keep private',
    schedule: 'private task reference',
    history: ['private message'],
  })
  assert.match(request, /Do not schedule anything/)
  assert.match(request, /separate permission/)
  assert.deepEqual(JSON.parse(request.split('\n').at(-1)), {
    name: animal.name,
    personality: skill.personality,
    prompt: skill.prompt,
    requestedPermissions: ['web_search'],
  })
})

test('only the original Capybara can have a return greeting with its exact line', () => {
  const greeting = template({ id: capiId }, 'en')
  assert.equal(greeting.trigger, 'return')
  assert.deepEqual(validateAbility(greeting, capiId), greeting)
  assert.equal(template({ id: animal.id, species: 'capybara' }).trigger, 'idle')
  for (const id of [undefined, 'mine', animal.id]) assert.throws(() => validateAbility(greeting, id))
  assert.throws(() => validateAbility({ ...greeting, line: 'Different line' }, capiId))
  const entry = { revision: 'v1', definition: greeting }
  for (const override of [{ trigger: 'idle' }, { allowHost: true }])
    assert.throws(() => validateAgents({ [capiId]: { ...entry, ...override } }))
})

test('Capybara previews locally once and never infers a return from idle time, a reload or a new chat', async () => {
  const { open, storage, advance, messages, hosts, devices } = setup()
  const card = { id: capiId, name: 'Capybara', revision: 'return-v1' }
  const greeting = { ...template(card, 'en'), revision: card.revision }
  const local = open()
  await local.update(snapshot(card))
  const preview = { text: 'capi capi', generated: false, source: 'fallback' }
  assert.deepEqual(await local.runOnce(card, greeting, { allowHost: true }), preview)
  assert.equal(local.enabled(card), false)
  local.set(card, greeting, true, { trigger: 'return', allowHost: true })
  advance(7200000)
  await local.conversation()
  const saved = agentRecords(storage, [capiId])
  assert.equal(saved[capiId].allowHost, false)
  restoreAgents(storage, saved, [capiId])
  const restored = open()
  await restored.update(snapshot(card), () => greeting)
  assert.equal(restored.enabled(card), true)
  assert.equal(restored.options(card).trigger, 'return')
  assert.deepEqual(messages, [{ id: capiId, ...preview }])
  assert.deepEqual(hosts, [])
  assert.deepEqual(devices, [])
  await restored.update(snapshot(null))
  assert.equal(agentRecords(storage, [capiId])[capiId].enabled, false)
})

test('the older folder greeting still runs independently of automatic abilities', async () => {
  const { open } = setup()
  const founder = { ...animal, id: 'creator_suhan1996' }
  const old = globalThis.capiGreeting
  try {
    globalThis.capiGreeting = () => {}
    const local = open()
    await local.update(snapshot(founder))
    local.set(founder, skill, true)
    assert.equal(local.enabled(founder), false)
  } finally {
    if (old === undefined) delete globalThis.capiGreeting
    else globalThis.capiGreeting = old
  }
})

test('one-shot controls never enable an animal or grant subsequent host access', async () => {
  const { open, hosts, messages, storage, devices } = setup()
  const local = open()
  await local.update(snapshot())
  local.configure(animal, skill, { memory: 'private', schedule: 'private reminder' })
  assert.deepEqual(await local.runOnce(animal, skill), fallback)
  assert.equal(local.hasHost(), true)
  assert.equal(hosts.length, 0)
  assert.deepEqual(await local.runOnce(animal, skill, { allowHost: true }), {
    source: 'host',
    text: 'Try paper folding.',
    generated: true,
  })
  assert.deepEqual(hosts, [
    {
      name: 'Yuzu',
      trigger: 'manual',
      language: 'en',
      prompt: skill.prompt,
      line: skill.line,
      personality: 'Curious',
    },
  ])
  assert.equal(devices[0].memory, 'private')
  assert.equal(local.enabled(animal), false)
  assert.equal(local.options(animal).allowHost, false)
  assert.equal(local.options(animal).history.length, 2)
  assert.equal(messages.length, 2)
  assert.equal(agentRecords(storage, [animal.id])[animal.id].enabled, false)
  await open().update(snapshot(), () => skill)
  assert.equal(hosts.length, 1)
  assert.equal(messages.length, 2)
})

test('a ready local model always comes first, and untrusted responses never reach the canvas', async () => {
  const { open, hosts } = setup()
  const local = open({ generate: () => ({ generated: true, text: 'Look at the moon.' }) })
  await local.update(snapshot())
  assert.deepEqual(await local.runOnce(animal, skill, { allowHost: true }), {
    source: 'device',
    generated: true,
    text: 'Look at the moon.',
  })
  assert.equal(hosts.length, 0)
  for (const unsafe of ['', '<img>', 'https://example.org', 'x'.repeat(101), 'bad\ntext', {}, null, undefined]) {
    const app = open({ host: { runAbility: () => unsafe } })
    await app.update(snapshot())
    assert.deepEqual(await app.runOnce(animal, skill, { allowHost: true }), fallback)
  }
  const app = open({
    host: {
      runAbility() {
        throw Error('Host refused.')
      },
    },
  })
  await app.update(snapshot())
  assert.deepEqual(await app.runOnce(animal, skill, { allowHost: true }), fallback)
})

test('permission hints do not run tools, use private data, create tasks, or invite text claims of success', async () => {
  const { open, hosts, devices } = setup()
  const local = open()
  await local.update(snapshot())
  for (const scope of ['external_action', 'web_search', 'private_data']) {
    const request = { ...skill, permissions: [scope, 'schedule'] }
    assert.deepEqual(await local.runOnce(animal, request, { allowHost: true }), fallback)
  }
  assert.equal(hosts.length, 0)
  assert.equal(devices.length, 0)
  assert.throws(() => local.configure(animal, skill, { allowHost: true }))
  assert.throws(() => local.configure(animal, skill, { schedule: 'x'.repeat(161) }))
  assert.throws(() => local.configure(animal, skill, { memory: 'x'.repeat(321) }))
})

test('enabled arrival runs once across simultaneous requests and quick reloads, restored settings revoke host', async () => {
  const { open, storage, hosts, advance, messages } = setup()
  const first = open()
  await first.update(snapshot())
  first.set(animal, skill, true, { allowHost: true })
  const next = open()
  await Promise.all([next.update(snapshot(), () => skill), open().update(snapshot(), () => skill)])
  assert.equal(hosts.length, 1)
  assert.equal(messages.length, 1)
  advance(59999)
  await open().update(snapshot(), () => skill)
  assert.equal(hosts.length, 1)
  const records = agentRecords(storage, [animal.id])
  assert.equal(records[animal.id].allowHost, true)
  assert.equal(records[animal.id].lastArrival, 0)
  assert.deepEqual(records[animal.id].definition, definition)
  restoreAgents(storage, records, [animal.id])
  advance(1)
  const restored = open()
  await restored.update(snapshot(), () => skill)
  assert.equal(restored.enabled(animal), true)
  assert.equal(restored.options(animal).allowHost, false)
  assert.equal(hosts.length, 1)
  assert.equal(messages.length, 2)
  assert.equal(messages.at(-1).source, 'fallback')
})

test('manual override, owner and founder behavior, and portable history limits', async () => {
  const { open, hosts, messages, advance, storage } = setup()
  const me = { ...animal, id: 'mine' }
  const local = open()
  await local.update(snapshot(me))
  local.set(me, skill, true, { trigger: 'manual', allowHost: true })
  const next = open()
  await next.update(snapshot(me), () => skill)
  advance(3600000)
  await next.conversation()
  assert.equal(messages.length, 0)
  assert.equal(next.options(me).trigger, 'manual')
  for (let i = 0; i < 12; i++) {
    advance(1)
    await next.runOnce(me, skill, { allowHost: true })
  }
  assert.equal(hosts.length, 12)
  const [first, ...rest] = agentRecords(storage, ['mine']).mine.history
  assert.equal(first.at, 3600003)
  assert.equal(rest.length, 9)
  const capy = { ...animal, id: 'creator_suhan1996' }
  await next.update(snapshot(capy))
  next.set(capy, skill, true)
  assert.equal(next.enabled(capy), true)
  assert.deepEqual(await next.runOnce(capy, skill), fallback)
})

test('idle checks on reopen and each conversation restart the interval, including across a restore', async () => {
  const { open, storage, messages, advance } = setup()
  const app = open()
  await app.update(snapshot())
  app.set(animal, skill, true, { trigger: 'idle' })
  advance(3599999)
  await open().update(snapshot(), () => skill)
  advance(1)
  await open().update(snapshot(), () => skill)
  assert.equal(messages.length, 0)
  advance(3600000)
  restoreAgents(storage, agentRecords(storage, [animal.id]), [animal.id])
  const returned = open()
  await returned.update(snapshot(), () => skill)
  await returned.conversation()
  assert.equal(messages.length, 1)
  assert.equal(returned.options(animal).history[0].event, 'idle')
})

test('host and local jobs are deduplicated and suppressed by reset, revision changes, removal and disable', async () => {
  for (const reason of ['reset', 'revision', 'removed', 'disabled', 'complete']) {
    const { open, hosts, messages } = setup()
    const gate = Promise.withResolvers()
    let attempts = 0
    const local = open({
      generate: () => {
        attempts++
        return gate.promise
      },
    })
    await local.update(snapshot())
    local.set(animal, skill, true, { allowHost: true })
    const jobs = [
      local.runOnce(animal, skill, { allowHost: true }),
      local.runOnce(animal, skill, { allowHost: true }),
    ]
    if (reason === 'reset') local.reset()
    if (reason === 'revision') await local.update(snapshot({ ...animal, revision: 'new' }))
    if (reason === 'removed') await local.update(snapshot(null))
    if (reason === 'disabled') local.set(animal, null, false)
    gate.resolve(fallback)
    await Promise.all(jobs)
    assert.equal(attempts, 1)
    assert.equal(hosts.length, reason === 'complete' ? 1 : 0)
    assert.equal(messages.length, hosts.length)
  }
})

test('legacy opt-ins migrate without host access and do not replay existing posts', async () => {
  const { open, storage, messages, hosts } = setup()
  storage.setItem('zoo:local:mine:' + animal.id, animal.revision)
  storage.setItem('zoo:local:mine:post:' + animal.id, '10')
  const app = open()
  const update = (id) =>
    app.update(snapshot(animal, [{ id, author: animal }]), () => ({ ...skill, trigger: 'post' }))
  await update(10)
  assert.equal(messages.length, 0)
  await update(11)
  await update(11)
  assert.equal(hosts.length, 0)
  assert.equal(messages.length, 1)
  const record = agentRecords(storage, [animal.id])[animal.id]
  assert.equal(record.latestPost, 11)
  assert.equal(record.enabled, true)
  assert.equal(record.allowHost, false)
  assert.equal(storage.getItem('zoo:local:mine:' + animal.id), null)
})

test('portable records accept inert metadata only and reject arbitrary reader keys or malformed abilities', () => {
  const { storage } = setup()
  const entry = { revision: 'revision', definition }
  for (const extra of [
    { line: 'x'.repeat(81) },
    { trigger: 'scheduled' },
    { capability: 'x'.repeat(121) },
    { personality: 'x'.repeat(121) },
    { prompt: '\n' },
    { permissions: ['web_search', 'web_search'] },
    { permissions: ['secret'] },
    { tools: ['private'] },
  ])
    assert.throws(() => validateAbility({ ...definition, ...extra }))
  assert.throws(() => validateAgents(JSON.parse('{"__proto__":{}}')))
  for (const invalid of [
    { key: 'private' },
    { memory: 'hello\n' },
    { enabled: 1 },
    { allowHost: 'true' },
    { trigger: 'cron' },
    { history: [{}] },
    { latestPost: -2 },
    { lastArrival: 0.5 },
    { definition: { ...definition, external: true } },
  ])
    assert.throws(() => validateAgents({ mine: { ...entry, ...invalid } }))
  assert.throws(() => restoreAgents(storage, { creator_other: entry }, ['mine']))
  assert.deepEqual(agentRecords(storage, ['mine']), {})
})

test('a changed definition invalidates old consent across upgrades, even after rolling back', async () => {
  const { open, hosts, storage } = setup()
  const current = open()
  await current.update(snapshot())
  current.set(animal, skill, true, { allowHost: true })
  current.configure(animal, skill, { memory: 'Watch the stars.' })
  const changed = { ...animal, revision: 'updated' }
  const update = open()
  await update.update(snapshot(changed), () => ({ ...skill, revision: 'updated', prompt: 'Different prompt' }))
  assert.equal(update.enabled(changed), false)
  assert.equal(update.options(changed).changed, true)
  assert.equal(update.options(changed).allowHost, false)
  assert.equal(update.options(changed).memory, 'Watch the stars.')
  assert.equal(agentRecords(storage, [animal.id])[animal.id].enabled, false)
  const rollback = open()
  await rollback.update(snapshot(), () => skill)
  assert.equal(rollback.enabled(animal), false)
  assert.deepEqual(hosts, [])
})

test('recent chat-only arrivals are not repeated by a preview or replaced by a stale imported prompt', async () => {
  const { open, storage, advance, devices } = setup()
  const entry = {
    revision: skill.revision,
    enabled: true,
    definition: { ...definition, prompt: 'Unrecognized prompt' },
    history: [{ at: 0, event: 'arrival', source: 'chat', text: 'Hello' }],
  }
  restoreAgents(storage, { [animal.id]: entry }, [animal.id])
  await open().update(snapshot(), () => skill)
  assert.equal(devices.length, 0)
  assert.equal(agentRecords(storage, [animal.id])[animal.id].definition.prompt, skill.prompt)
  advance(60000)
  await open().update(snapshot(), () => skill)
  assert.deepEqual(devices, [definition])
})

test('an approved host receives a snapshot even if the panel is edited while checking device availability', async () => {
  const { open, hosts } = setup()
  const gate = Promise.withResolvers()
  const local = open({ generate: () => gate.promise })
  await local.update(snapshot())
  const selected = { ...skill }
  const result = local.runOnce(animal, selected, { allowHost: true })
  selected.prompt = 'Different prompt.'
  gate.resolve(fallback)
  await result
  assert.equal(hosts[0].prompt, skill.prompt)
})
