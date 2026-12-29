import assert from 'node:assert/strict'
import { test } from 'node:test'
import { companions, speakLine } from '../public/companion.js'

const pet = { id: 'pet', revision: 'grant-1' }
const newer = { ...pet, revision: 'grant-2' }
const skill = { revision: pet.revision, trigger: 'arrival', prompt: '轻声问候', line: '你好！' }
const projected = { prompt: skill.prompt, line: skill.line, trigger: skill.trigger }
const fallback = { text: skill.line, generated: false }

function snapshot(animals = [pet], posts = [], id = 'reader') {
  return { me: { pet: { id } }, language: 'zh', library: { animals, posts } }
}

function device() {
  const values = new Map()
  const storage = {
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, value) => values.set(k, value),
    removeItem: (k) => values.delete(k),
  }
  const calls = []
  const lines = []
  let now = 0
  const open = (
    generate = async (definition, language) => {
      calls.push({ definition, language })
      return fallback
    },
  ) =>
    companions({
      storage,
      clock: () => now,
      generate,
      show: (animal, result) => lines.push({ animal, result }),
    })
  return { open, calls, lines, advance: (ms) => (now += ms) }
}

test('No model request or download when an on-device model is not ready', async () => {
  assert.deepEqual(await speakLine(skill, 'zh', null), fallback)
  let creates = 0
  const create = async () => {
    creates++
    throw Error('no local model')
  }
  for (const state of ['unavailable', 'downloadable', 'downloading']) {
    assert.deepEqual(await speakLine(skill, 'zh', { availability: async () => state, create }), fallback)
  }
  assert.equal(creates, 0)
  assert.deepEqual(await speakLine(skill, 'zh', { availability: async () => 'available', create }), fallback)
  assert.equal(creates, 1)
})

test('A ready model sees only greeting fields and its session is disposed', async () => {
  let init,
    input,
    options,
    disposed = 0
  const model = {
    availability: async () => 'available',
    create: async (config) => {
      init = config
      return {
        prompt: async (text, opts) => {
          input = text
          options = opts
          return '  欢迎回来  '
        },
        destroy: () => disposed++,
      }
    },
  }
  const result = await speakLine({ ...skill, conversation: 'private', url: 'https://example.org/' }, 'zh', model)
  assert.deepEqual(result, { text: '欢迎回来', generated: true })
  assert.deepEqual(JSON.parse(input), {
    event: 'arrival',
    language: 'zh',
    hint: skill.prompt,
    example: skill.line,
  })
  assert.deepEqual(Object.keys(init).sort(), ['initialPrompts', 'signal'])
  assert.equal(init.initialPrompts[0].role, 'system')
  assert.doesNotMatch(JSON.stringify(init), /private|example\.org|轻声问候|grant-1/)
  assert.ok(init.signal instanceof AbortSignal)
  assert.equal(options.signal, init.signal)
  assert.equal(disposed, 1)
})

test('Model errors, long and unsafe output all keep the approved fallback', async () => {
  const cases = [
    '',
    'a'.repeat(101),
    '<b>',
    'a\nb',
    'a\u200bb',
    'a\u2028b',
    'HTTPS://example.org',
    'www.site',
    null,
  ]
  let disposed = 0
  for (const response of cases) {
    const model = {
      availability: async () => 'available',
      create: async () => ({
        async prompt() {
          if (response === null) throw Error('timeout')
          return response
        },
        destroy() {
          disposed++
          throw Error('already destroyed')
        },
      }),
    }
    assert.deepEqual(await speakLine(skill, 'zh', model), fallback)
  }
  assert.equal(disposed, cases.length)
})

test('A subscription alone cannot load or run an ability, and stale panels cannot grant it', async () => {
  const { open, calls, lines } = device()
  const local = open()
  let loads = 0
  await local.update(snapshot(), () => {
    loads++
    return skill
  })
  local.set(pet, { ...skill, revision: newer.revision }, true)
  local.set(newer, { ...skill, revision: newer.revision }, true)
  await local.tryNow(pet)
  assert.equal(local.enabled(pet), false)
  assert.equal(local.enabled(newer), false)
  assert.equal(loads, 0)
  assert.deepEqual(calls, [])
  local.set(pet, skill, true)
  await local.tryNow(newer)
  await local.tryNow(pet)
  local.set(pet, null, false)
  await local.tryNow(pet)
  assert.deepEqual(calls, [{ definition: { ...projected, trigger: 'manual' }, language: 'zh' }])
  assert.deepEqual(lines, [{ animal: pet, result: { ...fallback, source: 'fallback' } }])
  assert.equal(local.enabled(pet), false)
})

test('An arrival runs once per opening for the approving reader and device only', async () => {
  const { open, calls } = device()
  const local = open()
  await local.update(snapshot())
  local.set(pet, skill, true)
  const next = open()
  const loaded = []
  const load = (id) => {
    loaded.push(id)
    return skill
  }
  await next.update(snapshot([pet], [], 'other'), load)
  await device().open().update(snapshot(), load)
  assert.deepEqual(loaded, [])
  await next.update(snapshot(), load)
  await next.update(snapshot(), load)
  assert.deepEqual(loaded, [pet.id])
  assert.equal(calls.length, 1)
  await next.update(snapshot([newer]), load)
  await next.tryNow(pet)
  assert.equal(calls.length, 1)
  assert.equal(next.enabled(pet), false)
  assert.equal(next.enabled(newer), false)
})

test('Each new conversation restarts the full one-hour idle interval', async () => {
  const { open, calls, advance } = device()
  const local = open()
  await local.update(snapshot())
  local.set(pet, { ...skill, trigger: 'idle' }, true)
  await local.conversation()
  assert.equal(calls.length, 0)
  advance(3599999)
  await local.conversation()
  advance(1)
  await local.conversation()
  assert.equal(calls.length, 0)
  advance(3600000)
  await local.conversation()
  assert.equal(calls.length, 1)
})

test('Post greetings ignore existing, unrelated, repeated and out-of-order posts', async () => {
  const { open, calls } = device()
  const local = open()
  const update = (id) =>
    local.update(
      snapshot(
        [pet],
        [
          { id, author: pet },
          { id: id + 30, author: { id: 'other' } },
        ],
      ),
    )
  await update(10)
  local.set(pet, { ...skill, trigger: 'post' }, true)
  await update(10)
  await update(9)
  await update(10)
  assert.equal(calls.length, 0)
  await update(11)
  await update(11)
  assert.equal(calls.length, 1)
})

test('A late ability fetch cannot undo a new revision, removal, or account change', async () => {
  for (const replacement of [snapshot([newer]), snapshot([]), snapshot([pet], [], 'other')]) {
    const { open, calls } = device()
    const local = open()
    await local.update(snapshot())
    local.set(pet, skill, true)
    const next = open()
    const gate = Promise.withResolvers()
    const pending = next.update(snapshot(), () => gate.promise)
    await next.update(replacement)
    gate.resolve(skill)
    await pending
    await next.tryNow(pet)
    assert.deepEqual(calls, [])
  }
})

test('The fetched definition must prove the same revision as the stored approval', async () => {
  for (const revision of [undefined, newer.revision]) {
    const { open, calls } = device()
    const local = open()
    await local.update(snapshot())
    local.set(pet, skill, true)
    const next = open()
    await next.update(snapshot(), () => ({ ...skill, revision, prompt: 'unapproved' }))
    await next.tryNow(pet)
    assert.equal(next.enabled(pet), false)
    assert.deepEqual(calls, [])
  }
})

test('A later poll can finish arrival once while an older poll is in flight', async () => {
  const { open, calls } = device()
  const local = open()
  await local.update(snapshot())
  local.set(pet, skill, true)
  const next = open()
  const gate = Promise.withResolvers()
  const pending = next.update(snapshot(), () => gate.promise)
  await next.update(snapshot(), () => skill)
  gate.resolve({ ...skill, revision: newer.revision })
  await pending
  assert.equal(next.enabled(pet), true)
  assert.deepEqual(calls, [{ definition: projected, language: 'zh' }])
})

test('Disabling on a second tab suppresses generation already in flight', async () => {
  const { open, lines } = device()
  const gate = Promise.withResolvers()
  const local = open(() => gate.promise)
  const second = open()
  await local.update(snapshot())
  await second.update(snapshot())
  local.set(pet, skill, true)
  const pending = local.tryNow(pet)
  second.set(pet, null, false)
  gate.resolve(fallback)
  await pending
  assert.deepEqual(lines, [])
})
