import { agentRecords, restoreAgents, validateAbility, validateAgents } from './companion.js'
import { validateDesign } from './design.js'
import { deviceLanguage, L } from './i18n.js'
import { adoptions, starterAnimal, upgradeStarter } from './starter.js'

// Zoo-state.json is personal data. Never serialize a Storage object, the
// application's catalog, private keys, or a copy of the executable application.
export const portableLimit = 2 * 1024 * 1024
const positionKey = 'zoo:position:v1:'
const importedID = /^local_[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const designFields = ['name', 'species', 'color', 'sketch']
const personalFields = ['pet', 'subscriptions', 'imports', 'ability']
const fields = [...personalFields, 'version', 'preferences', 'positions', 'agents']

function check(ok) {
  if (!ok) throw Error(L('Check your Zoo-state.json file.', '请检查 Zoo-state.json 存档。'))
}

function keys(value, allowed) {
  check(value && typeof value === 'object' && !Array.isArray(value))
  const names = Object.keys(value)
  if (allowed) check(names.every((name) => allowed.includes(name)))
  return names
}

function drawing(input, imported = false) {
  keys(input, imported ? [...designFields, 'id', 'level'] : designFields)
  const { id, level, ...appearance } = input
  const pet = validateDesign(appearance)
  check(pet.name && pet.species && pet.color)
  if (imported) {
    check(typeof id === 'string' && importedID.test(id))
    pet.id = id
    if (level !== undefined) {
      check(Number.isInteger(level) && level >= 1 && level <= 9999)
      pet.level = level
    }
  }
  return pet
}

function personal(data, legacy) {
  const pet = drawing(data.pet)
  const count = keys(data.subscriptions).length
  const subscriptions = adoptions(data.subscriptions)
  check(count <= 512 && count === Object.keys(subscriptions).length)
  const list = legacy && data.imports === undefined ? [] : data.imports
  check(Array.isArray(list) && list.length <= 6)
  const imports = list.map((item) => drawing(item, true))
  check(new Set(imports.map((item) => item.id)).size === imports.length)
  return {
    pet: legacy ? upgradeStarter(pet, starterAnimal) : pet,
    subscriptions,
    imports,
    ...(data.ability !== undefined && { ability: validateAbility(data.ability) }),
  }
}

function actorIDs({ subscriptions, imports }) {
  return ['mine', ...Object.keys(subscriptions), ...imports.map((item) => item.id)]
}

function position(value) {
  keys(value, ['x', 'y', 'order'])
  const { x, y, order } = value
  check([x, y].every((axis) => Number.isFinite(axis) && axis >= 0 && axis <= 1))
  check(Number.isSafeInteger(order) && order > 0 && order < Number.MAX_SAFE_INTEGER)
  return { x, y, order }
}

export function parsePortable(text) {
  check(
    typeof text === 'string' &&
      text.length <= portableLimit &&
      new TextEncoder().encode(text).length <= portableLimit,
  )
  let data
  try {
    data = JSON.parse(text)
  } catch {
    check(false)
  }
  const legacy = data?.version === undefined
  if (!legacy && data.version !== 1)
    throw Error(L('This save needs a different Zoo version.', '这个存档需要其他版本的 Zoo。'))
  keys(data, legacy ? personalFields : fields)
  const state = personal(data, legacy)
  const preferences = legacy ? { language: deviceLanguage(globalThis.navigator), sound: false } : data.preferences
  keys(preferences, ['language', 'sound'])
  check(['en', 'zh'].includes(preferences.language) && typeof preferences.sound === 'boolean')
  const positions = {}
  const ids = new Set(actorIDs(state))
  for (const id of keys(legacy ? {} : data.positions)) {
    check(ids.has(id))
    positions[id] = position(data.positions[id])
  }
  for (const id of keys(legacy ? {} : data.agents)) check(id === 'mine' || Object.hasOwn(state.subscriptions, id))
  const agents = legacy ? {} : validateAgents(data.agents)
  const portable = { version: 1, ...state, preferences, positions, agents }
  // Check decoded fields too, including comments inside an imported sketch.
  check(!/zoo_(?:edit|web|mcp|hook|feed)_/i.test(JSON.stringify(portable)))
  return portable
}

export function createPortable({ state, storage, language, sound }) {
  const data = personal(state, false)
  const positions = {}
  for (const id of actorIDs(data)) {
    const raw = storage.getItem(positionKey + id)
    if (raw === null) continue
    try {
      positions[id] = position(JSON.parse(raw))
    } catch {
      // Match the field renderer. A damaged anchor isn't a lost animal.
    }
  }
  const agents = agentRecords(storage, ['mine', ...Object.keys(data.subscriptions)])
  return parsePortable(
    JSON.stringify({ version: 1, ...data, preferences: { language, sound }, positions, agents }),
  )
}

// The host may include a private, inert copy in a disposable chat preview.
// The caller decides whether to apply it. A normal download ignores it.
export function embeddedPortable(doc) {
  if (!doc?.querySelector('main[data-zoo-chat]')) return
  const blocks = doc.querySelectorAll('script#zoo-state[type="application/json"]')
  if (!blocks.length) return
  check(blocks.length === 1 && !blocks[0].hasAttribute('src'))
  return parsePortable(blocks[0].textContent)
}

export function restorePortable(portable, { storage, previous }) {
  const { version, positions, agents, preferences, ...state } = parsePortable(JSON.stringify(portable))
  const ids = new Set(actorIDs(state))
  if (previous) for (const id of actorIDs(previous)) ids.add(id)

  // Stage the complete replacement first. Even changes to agent-ledger keys
  // must participate in the rollback if the browser runs out of storage.
  const changes = new Map()
  const staged = {
    getItem: (key) => (changes.has(key) ? changes.get(key) : storage.getItem(key)),
    setItem: (key, value) => changes.set(key, String(value)),
    removeItem: (key) => changes.set(key, null),
  }
  for (const id of ids) {
    const key = positionKey + id
    if (Object.hasOwn(positions, id)) staged.setItem(key, JSON.stringify(positions[id]))
    else staged.removeItem(key)
  }
  restoreAgents(
    staged,
    agents,
    [...ids].filter((id) => !id.startsWith('local_')),
  )
  staged.setItem('zoo:sound', preferences.sound ? 'on' : 'off')
  staged.setItem('zoo:local:v1', JSON.stringify(state))

  const undo = []
  const write = (key, value) => (value === null ? storage.removeItem(key) : storage.setItem(key, value))
  try {
    for (const [key, value] of changes) {
      const old = storage.getItem(key)
      if (old === value) continue
      write(key, value)
      undo.push([key, old])
    }
  } catch (error) {
    for (const [key, old] of undo.reverse()) write(key, old)
    throw error
  }
  return state
}
