import { species } from './animals.js'

const message = (en, zh) => (globalThis.navigator?.language?.startsWith('zh') ? zh : en)

// A sketch is an envelope. Read just the data header, never execute or upload its JavaScript.
export async function readAnimals(file) {
  if (!file || file.size > 128 * 1024)
    throw new Error(message('Choose a Zoo file up to 128 KB.', '请选择不超过 128 KB 的 Zoo 文件。'))
  const first = (await file.slice(0, 2048).text()).split(/\r?\n/, 1)[0]
  const prefix = '// ZOO/1 '
  if (!first.startsWith(prefix))
    throw new Error(message('Choose a sketch.js exported by Zoo.', '请选择由 Zoo 导出的 sketch.js。'))
  const invalid = message('Invalid Zoo animal data.', '无法识别 Zoo 造型数据。')
  let pets
  try {
    pets = JSON.parse(first.slice(prefix.length))
  } catch {
    throw new Error(invalid)
  }
  function valid(p) {
    return (
      p &&
      Object.keys(p).length === 4 &&
      typeof p.name === 'string' &&
      /^[\p{L}\p{M}\p{N} _·-]{1,12}$/u.test(p.name) &&
      p.name.trim() &&
      typeof p.species === 'string' &&
      Object.hasOwn(species, p.species) &&
      typeof p.color === 'string' &&
      /^#[0-9a-fA-F]{6}$/.test(p.color) &&
      Number.isInteger(p.level) &&
      p.level >= 1 &&
      p.level <= 9999
    )
  }
  if (!Array.isArray(pets) || pets.length !== 1 || !pets.every(valid)) throw new Error(invalid)
  return pets
}

import { starterAnimal } from './starter.js'
import { isCreatorName } from './author.js'
import { template } from './abilities.js'
import { edition } from './edition.js'

const key = 'zoo:local:v1'
const founder = 'creator_suhan1996'
const fresh = () => ({ pet: { ...starterAnimal }, subscriptions: { [founder]: 'follow' }, imports: [] })

// Older downloads kept opt-outs only in this browser. Carry one forward once,
// before fetching RSS, only for the same animal and the default subscription.
// Do not add follows from a different installation that used the same port.
export function legacyOptOut(state, stored, pet) {
  return (
    !state.folderSubscriptions &&
    !state.subscriptions[founder] &&
    stored[founder] === 'follow' &&
    Object.keys(stored).length === 1 &&
    ['name', 'species', 'color'].every((k) => state.pet[k] === pet?.[k])
  )
}

function validShape(pet) {
  return (
    pet &&
    typeof pet.name === 'string' &&
    /^[\p{L}\p{M}\p{N} _·-]{1,12}$/u.test(pet.name) &&
    pet.name.trim() &&
    Object.hasOwn(species, pet.species) &&
    /^#[\da-f]{6}$/i.test(pet.color)
  )
}

// Only read the documented RSS fields. No HTML, enclosure or script in an item is executed.
export function readFeed(xml, id) {
  if (xml.length > 512000 || /<!DOCTYPE/i.test(xml)) throw Error('Invalid feed')
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const shape = doc.getElementsByTagNameNS('urn:zoo:animal', 'animal')[0]
  if (doc.querySelector('parsererror') || shape?.getAttribute('id') !== id) throw Error('Unexpected feed')
  const animal = Object.fromEntries(['name', 'species', 'color'].map((k) => [k, shape.getAttribute(k)]))
  const posts = new Map()
  for (const item of doc.querySelectorAll('channel > item')) {
    const text = (k) => item.querySelector(k)?.textContent?.trim() || ''
    const url = URL.parse(text('link')),
      guid = text('guid'),
      at = Date.parse(text('pubDate'))
    if (
      !guid ||
      posts.has(guid) ||
      !Number.isFinite(at) ||
      !url ||
      !['https:', 'http:'].includes(url.protocol) ||
      url.username ||
      url.password
    )
      continue
    posts.set(guid, {
      id: id + '/' + guid,
      at,
      url: url.href,
      title: text('title') || url.host,
      domain: url.host,
      category: text('category'),
    })
    if (posts.size === 60) break
  }
  const meta = doc.getElementsByTagNameNS('urn:zoo:animal', 'ability')[0]
  const skill = meta ? JSON.parse(meta.textContent) : null
  const ability =
    skill &&
    ['idle', 'arrival', 'post'].includes(skill.trigger) &&
    typeof skill.prompt === 'string' &&
    skill.prompt.length <= 320 &&
    typeof skill.line === 'string' &&
    skill.line.length <= 80
      ? { trigger: skill.trigger, prompt: skill.prompt, line: skill.line }
      : undefined
  return { animal: validShape(animal) ? animal : null, posts: [...posts.values()], ability }
}

export function client({ change, notify }) {
  const localScript = (name) => document.querySelector('script[src="./' + name + '?edit"]')
  const localFiles = location.hostname === '127.0.0.1' && Boolean(localScript('mine.js'))
  const origin = localFiles ? 'https://zoo-mcp-library.vercel.app' : location.origin
  let state = fresh(),
    directory = [],
    cards = [],
    timer,
    polling = false,
    nextPull = 0
  const feeds = new Map()
  const failed = new Set()
  const save = () => localStorage.setItem(key, JSON.stringify(state))
  const load = () => {
    try {
      const stored = JSON.parse(localStorage.getItem(key))
      if (
        validShape(stored?.pet) &&
        !isCreatorName(stored.pet.name) &&
        stored.subscriptions &&
        Array.isArray(stored.imports)
      )
        state = stored
    } catch {}
  }
  function render() {
    const pet = { id: 'mine', ...state.pet }
    const animals = [{ ...pet, kind: 'resident', mine: true, slot: 0 }]
    const posts = []
    cards = directory.map(({ author, animal }) => {
      const id = 'creator_' + author.handle
      const mode = state.subscriptions[id] || 'off'
      const cached = mode === 'off' ? null : feeds.get(id)
      const item = {
        ...(cached?.animal || animal),
        id,
        author,
        mode,
        feedState: failed.has(id) ? 'stale' : cached ? 'ready' : 'pending',
        listed: true,
        feed: origin + '/feed/' + id + '.xml',
        mcp: origin + '/mcp/' + (id === founder ? 'capi' : id),
      }
      if (mode !== 'off') {
        item.revision = JSON.stringify([id, cached?.ability || template(item)])
        for (const post of cached?.posts || []) posts.push({ ...post, author: item })
        if (id === founder || mode === 'adopt')
          animals.push({
            ...item,
            kind: id === founder ? 'creator' : 'adopted',
            slot: animals.length,
            mine: false,
          })
      }
      return item
    })
    for (const a of state.imports) animals.push({ ...a, kind: 'imported', mine: false, slot: animals.length })
    change({
      code: 'me',
      me: { pet, hasAnimal: true, ability: state.ability },
      park: { mine: true, animals, nearby: [] },
      library: { animals: [{ ...pet, listed: false }, ...cards], posts: posts.sort((a, b) => b.at - a.at) },
    })
  }
  async function updateDirectory() {
    const response = await fetch('/feed/library.xml', {
      cache: 'no-cache',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(8500),
    })
    if (!response.ok) return
    const xml = await response.text()
    if (xml.length > 1024000 || /<!DOCTYPE/i.test(xml)) return
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    if (doc.querySelector('parsererror') || !doc.getElementsByTagNameNS('urn:zoo:animal', 'directory').length)
      return
    const next = Array.from(doc.getElementsByTagNameNS('urn:zoo:animal', 'profile'), (node) => {
      const { author, animal } = JSON.parse(node.textContent)
      if (
        !validShape(animal) ||
        !/^[a-z0-9-]{1,39}$/i.test(author.handle) ||
        author.handle !== node.getAttribute('handle')
      )
        throw Error('Invalid profile')
      return { author, animal }
    })
    if (!next.some((c) => c.author.handle === 'suhan1996')) return
    directory = next
    localStorage.setItem('zoo:directory', JSON.stringify(next))
  }
  // The launcher learns newly reviewed handles from the directory feed.
  // Wait for that registration before requesting a newly discovered feed.
  async function pull() {
    await updateDirectory().catch(() => {})
    const subscribed = directory
      .map(({ author }) => 'creator_' + author.handle)
      .filter((id) => state.subscriptions[id])
    const results = await Promise.allSettled(
      subscribed.map(async (id) => {
        const res = await fetch('/feed/' + id + '.xml', {
          cache: 'no-cache',
          credentials: 'omit',
          redirect: 'error',
          signal: AbortSignal.timeout(8000),
        })
        if (!res.ok) throw Error('RSS unavailable')
        const data = readFeed(await res.text(), id)
        if (!state.subscriptions[id]) return
        if (res.headers.get('X-Zoo-Feed') === 'stale') {
          // A restarted offline runner only has the installation snapshot.
          // Never replace a reader's newer, cached posts with that snapshot.
          if (!feeds.has(id)) feeds.set(id, data)
          failed.add(id)
          return
        }
        failed.delete(id)
        feeds.set(id, data)
        try {
          localStorage.setItem('zoo:rss:' + id, JSON.stringify(data))
        } catch {}
      }),
    )
    results.forEach((result, i) => {
      const id = subscribed[i]
      if (result.status === 'rejected' && state.subscriptions[id]) failed.add(id)
    })
    render()
  }
  // A new subscription can arrive mid-refresh. Finish the current read, then
  // honour the pending change instead of missing the next five-minute window.
  function schedule() {
    clearTimeout(timer)
    if (document.hidden || polling) return
    const delay = nextPull - Date.now()
    if (delay > 0) {
      timer = setTimeout(schedule, delay)
      return
    }
    polling = true
    nextPull = Infinity
    pull().finally(() => {
      polling = false
      if (nextPull === Infinity) nextPull = Date.now() + 300000
      schedule()
    })
  }
  async function refresh() {
    render()
    schedule()
  }
  async function start() {
    load()
    if (localFiles && window.zooSubscriptions) {
      const stored = window.zooSubscriptions
      if (legacyOptOut(state, stored, window.zooPet)) {
        await persist('subscriptions.js', {})
        state.subscriptions = {}
      } else {
        state.subscriptions = { ...stored }
      }
      state.folderSubscriptions = true
    }
    if (localFiles && validShape(window.zooPet) && !isCreatorName(window.zooPet.name)) {
      const { name, species, color } = window.zooPet
      state.pet = { name, species, color }
    } else if (localFiles) {
      notify(message('Invalid mine.js. Kept your last animal.', 'mine.js 形象无效，已保留原形象'))
    }
    try {
      const response = await fetch('/creators.json', {
        credentials: 'omit',
        cache: 'no-cache',
        redirect: 'error',
        signal: AbortSignal.timeout(6000),
      })
      if (!response.ok) throw Error()
      directory = await response.json()
      const remembered = localFiles && JSON.parse(localStorage.getItem('zoo:directory') || 'null')
      if (remembered?.length) directory = remembered
      localStorage.setItem('zoo:directory', JSON.stringify(directory))
    } catch {
      directory = JSON.parse(localStorage.getItem('zoo:directory') || '[]')
      if (!directory.length)
        directory = [
          {
            author: { handle: 'suhan1996', name: 'Han Su' },
            animal: { name: 'Capybara', species: 'capybara', color: species.capybara[1] },
          },
        ]
    }
    for (const id of Object.keys(state.subscriptions)) {
      try {
        const data = JSON.parse(localStorage.getItem('zoo:rss:' + id))
        if (data?.posts) feeds.set(id, data)
      } catch {}
    }
    save()
    return refresh()
  }
  async function persist(name, value) {
    if (!localFiles) return
    const script = localScript(name)
    const revision = script?.dataset.revision
    const changed = message('File changed. Reload before saving.', '文件已更新，请刷新后再试')
    if (!revision) throw Error(changed)
    const result = await fetch('/' + name, {
      method: 'PUT',
      credentials: 'omit',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', 'X-Zoo-Local': '1', 'If-Match': revision },
      body: JSON.stringify(value),
    }).catch(() => null)
    if (result?.status === 412) throw Error(changed)
    if (!result?.ok) throw Error(message('Could not save ' + name, '无法在本地保存 ' + name))
    script.dataset.revision = result.headers.get('ETag') || ''
  }
  async function api(path, data) {
    if (path.startsWith('ability') && !data) {
      const id = new URLSearchParams(path.split('?')[1]).get('target')
      if (!id) return state.ability || template(state.pet, navigator.language.startsWith('zh') ? 'zh' : 'en')
      const item = cards.find((c) => c.id === id && c.mode !== 'off')
      if (!item) throw Error('请先订阅。')
      return { ...(feeds.get(id)?.ability || template(item)), revision: item.revision }
    }
    if (path === 'pet') {
      const pet = { ...state.pet, ...data }
      if (
        !validShape(pet) ||
        isCreatorName(pet.name) ||
        Object.keys(data).some((k) => !['name', 'species', 'color'].includes(k))
      )
        throw Error('请检查动物形象。')
      await persist('mine.js', pet)
      state.pet = pet
    } else if (path === 'subscribe') {
      const { target, mode } = data
      if (
        !cards.some((c) => c.id === target) ||
        !['follow', 'off', 'adopt'].includes(mode) ||
        (target === founder && mode === 'adopt')
      )
        throw Error('无法订阅。')
      const next = { ...state.subscriptions }
      if (mode === 'off') delete next[target]
      else next[target] = mode
      await persist('subscriptions.js', next)
      state.subscriptions = next
      if (mode === 'off') {
        feeds.delete(target)
        failed.delete(target)
        localStorage.removeItem('zoo:rss:' + target)
      } else {
        nextPull = 0
      }
    } else if (path === 'ability') {
      state.ability = { trigger: data.trigger, prompt: data.prompt, line: data.line }
    } else if (path === 'remove') {
      state.imports = state.imports.filter((p) => p.id !== data.target)
    } else throw Error('未知的本地操作。')
    save()
  }
  function download() {
    const url = URL.createObjectURL(new Blob([edition([state.pet])], { type: 'text/javascript' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'sketch.js'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  async function importFile(file) {
    const [item] = await readAnimals(file)
    // A sketch carries no account or tracking ID. Reopening an identical
    // appearance should leave a single visitor and consume no extra slots.
    if (
      state.imports.some(
        (a) =>
          a.name === item.name &&
          a.species === item.species &&
          a.color.toLowerCase() === item.color.toLowerCase(),
      )
    )
      return
    if (isCreatorName(item.name))
      throw Error(message('This name belongs to the creator.', '这是创作者保留的名字。'))
    if (state.imports.length >= 6)
      throw Error(message('Remove an imported animal first.', '请先移除一只已导入的动物。'))
    state.imports.push({ ...item, id: 'local_' + crypto.randomUUID() })
    save()
    render()
  }
  window.addEventListener('storage', (e) => {
    if (e.key === key) {
      load()
      render()
    }
  })
  document.addEventListener('visibilitychange', schedule)
  window.addEventListener('online', () => {
    if (!failed.size) return
    nextPull = 0
    schedule()
  })
  return { start, refresh, api, download, importFile }
}
