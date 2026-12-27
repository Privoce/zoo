import { legacySite, site } from './origins.js'
import { species } from './animals.js'
import { compileCharacter } from './character.js'
import { L as message, language } from './i18n.js'

// Read a legacy data header or a bounded drawing. Never run an imported JS file.
export async function readAnimals(file) {
  if (!file || file.size > 128 * 1024)
    throw new Error(message('Choose a Zoo file up to 128 KB.', '请选择不超过 128 KB 的 Zoo 文件。'))
  const first = (await file.slice(0, 2048).text()).split(/\r?\n/, 1)[0]
  const invalid = message('Invalid Zoo animal data.', '无法识别 Zoo 造型数据。')
  if (first.startsWith('// ZOO/2 ')) {
    let pet
    try {
      pet = JSON.parse(first.slice(9))
    } catch {
      throw Error(invalid)
    }
    if (!validShape(pet) || Object.keys(pet).length !== 3) throw Error(invalid)
    const body = (await file.text()).slice(first.length).replace(/^\r?\n/, '')
    const marker = body.indexOf('\n' + playerMarker)
    const sketch = marker === -1 ? body.trimEnd() : body.slice(0, marker)
    try {
      compileCharacter(sketch)
    } catch (error) {
      const line = error.loc?.line ?? error.message?.match(/line (\d+)/)?.[1]
      throw Error(
        message('Check drawAnimal(p, z)', '请检查 drawAnimal(p, z)') +
          (line ? message(' · line ' + (+line + 1), ' · 第 ' + (+line + 1) + ' 行') : ''),
      )
    }
    return [{ ...pet, sketch }]
  }
  const prefix = '// ZOO/1 '
  if (!first.startsWith(prefix))
    throw new Error(message('Choose a sketch.js exported by Zoo.', '请选择由 Zoo 导出的 sketch.js。'))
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

import { adoptions, galleryHandle, galleryIds, sameAppearance, starterAnimal, upgradeStarter } from './starter.js'
import { isCreatorName } from './author.js'
import { template } from './abilities.js'
import { edition, playerMarker } from './edition.js'

const key = 'zoo:local:v1'
const founder = 'creator_suhan1996'
const galleryFiles = new Map(galleryIds.map((id) => ['creator_' + galleryHandle(id), id + '.js']))
const fresh = () => ({ pet: { ...starterAnimal }, subscriptions: { [founder]: 'adopt' }, imports: [] })

// Older downloads kept opt-outs only in this browser. Carry one forward once,
// before fetching RSS, only for the same animal and the default adoption.
// Do not add animals from a different installation that used the same port.
export function legacyOptOut(state, stored, pet) {
  return (
    !state.folderSubscriptions &&
    !state.subscriptions[founder] &&
    adoptions(stored)[founder] === 'adopt' &&
    Object.keys(stored).length === 1 &&
    ['name', 'species', 'color', 'sketch'].every((k) => state.pet[k] === pet?.[k])
  )
}

function validShape(pet) {
  if (pet?.sketch !== undefined) {
    try {
      compileCharacter(pet.sketch)
    } catch {
      return false
    }
  }
  return (
    pet &&
    typeof pet.name === 'string' &&
    /^[\p{L}\p{M}\p{N} _·-]{1,12}$/u.test(pet.name) &&
    pet.name.trim() &&
    typeof pet.species === 'string' &&
    Object.hasOwn(species, pet.species) &&
    typeof pet.color === 'string' &&
    /^#[\da-f]{6}$/i.test(pet.color)
  )
}

// Only read the documented RSS fields. No HTML, enclosure or script in an item is executed.
export function readFeed(xml, id) {
  if (xml.length > 512000 || /<!DOCTYPE/i.test(xml))
    throw Error(message('Could not read this feed.', '暂时无法读取动态。'))
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const shape = doc.getElementsByTagNameNS('urn:zoo:animal', 'animal')[0]
  if (doc.querySelector('parsererror') || shape?.getAttribute('id') !== id)
    throw Error(message('This feed belongs to a different animal.', '这不是该动物的动态。'))
  const animal = Object.fromEntries(['name', 'species', 'color'].map((k) => [k, shape.getAttribute(k)]))
  const sketch = doc.getElementsByTagNameNS('urn:zoo:animal', 'sketch')[0]
  if (sketch && id !== founder) {
    compileCharacter(sketch.textContent)
    animal.sketch = sketch.textContent
  }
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

export function client({ change, notify, storage = localStorage, widget }) {
  const localScript = (name) => document.querySelector('script[src="./' + name + '?edit"]')
  const localFiles = !widget && location.hostname === '127.0.0.1' && Boolean(localScript('mine.js'))
  const snapshot = window.zooSnapshot
  let offline = Boolean(snapshot) || (localFiles && new URLSearchParams(location.search).get('offline') === '1')
  // Only the widget loads public data cross-origin. A local kit still reads
  // the copies served by its launcher, including offline directory updates.
  const source = widget?.origin ?? ''
  const viewer = source || location.origin
  const origin = snapshot || localFiles || viewer === legacySite ? site : viewer
  let state = fresh(),
    directory = [],
    showingGallery = widget ? widget.view === 'gallery' : new URLSearchParams(location.search).has('gallery'),
    cards = [],
    timer,
    polling = false,
    nextPull = 0
  const hiddenPreviews = new Set()
  const feeds = new Map()
  const failed = new Set()
  const save = () => storage.setItem(key, JSON.stringify(state))
  const load = () => {
    try {
      const stored = JSON.parse(storage.getItem(key))
      if (
        validShape(stored?.pet) &&
        !isCreatorName(stored.pet.name) &&
        stored.subscriptions &&
        Array.isArray(stored.imports)
      ) {
        state = stored
        if (!localFiles) state.pet = upgradeStarter(state.pet, starterAnimal)
      }
    } catch {}
  }
  // A local file has no public ID. Only an unambiguous, complete match can
  // identify the published drawing for a credit or a copy-link action.
  function publicCard(pet) {
    if (pet.listed) return cards.find((card) => card.id === pet.id)
    const matches = cards.filter((card) => sameAppearance(pet, card))
    if (matches.length === 1) return matches[0]
  }
  function render() {
    const pet = { id: 'mine', ...state.pet }
    const animals = [{ ...pet, kind: 'resident', mine: true, slot: 0 }]
    const posts = []
    cards = directory.map(({ author, animal }) => {
      const id = 'creator_' + author.handle
      const adopted = state.subscriptions[id] === 'adopt'
      const cached = adopted ? feeds.get(id) : null
      const design = cached?.animal || animal
      const personalMilo = author.handle === galleryHandle('milo') && sameAppearance(pet, design)
      const item = {
        ...design,
        id,
        author,
        adopted,
        yours: personalMilo && !adopted,
        feedState: failed.has(id) ? 'stale' : cached ? 'ready' : offline ? 'stale' : 'pending',
        listed: true,
        galleryFile: galleryFiles.get(id),
        feed: origin + '/feed/' + id + '.xml',
        mcp: origin + '/mcp/' + (id === founder ? 'capi' : id),
      }
      if (adopted) {
        // Keep consent tied to the reviewed ability across UI language changes.
        item.revision = JSON.stringify([id, cached?.ability || template(item)])
        for (const post of cached?.posts || []) posts.push({ ...post, author: item })
        // An explicit adoption remains removable even when the owner later
        // restores their starter. Draw the cat only once until they differ.
        if (personalMilo) return item
        animals.push({
          ...item,
          kind: id === founder ? 'creator' : 'adopted',
          slot: animals.length,
          mine: false,
        })
      }
      return item
    })
    const visitor = (a, kind) => {
      if (!animals.some((b) => b.id === a.id || sameAppearance(a, b)))
        animals.push({ ...a, kind, mine: false, slot: animals.length })
    }
    // Imported sketches have no trusted byline. Credit only an exact,
    // unique match to a reviewed drawing, without changing the local file.
    function sketchAuthor(a) {
      if (!a.sketch) return
      return publicCard(a)?.author
    }
    for (const a of state.imports) visitor({ ...a, author: sketchAuthor(a) }, 'imported')
    // Gallery previews share the catalog ID. Adopting a drawing
    // can never add a second copy, and closing the gallery keeps adoptions.
    if (showingGallery) {
      for (const card of cards) if (card.galleryFile && !hiddenPreviews.has(card.id)) visitor(card, 'gallery')
    }
    change({
      code: 'me',
      me: { pet, hasAnimal: true, ability: state.ability, sketchAuthor: sketchAuthor(pet) },
      park: { mine: true, animals, nearby: [] },
      library: {
        animals: [{ ...pet, listed: false }, ...cards],
        posts: posts.sort((a, b) => b.at - a.at),
        gallery: showingGallery,
      },
    })
  }
  async function updateDirectory() {
    const response = await fetch(source + '/feed/library.xml', {
      cache: 'no-cache',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(8500),
    })
    if (!response.ok) return
    const xml = await response.text()
    if (xml.length > 4194304 || /<!DOCTYPE/i.test(xml)) return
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
        throw Error(message('Invalid creator profile.', '作者名片无效。'))
      return { author, animal }
    })
    if (!next.some((c) => c.author.handle === 'suhan1996')) return
    directory = next
    render()
    try {
      storage.setItem('zoo:directory', JSON.stringify(next))
    } catch {}
  }
  // The launcher learns newly reviewed handles from the directory feed.
  // Wait for that registration before requesting a newly discovered feed.
  async function pull() {
    await updateDirectory().catch(() => {})
    const adopted = directory
      .map(({ author }) => 'creator_' + author.handle)
      .filter((id) => state.subscriptions[id])
    const results = await Promise.allSettled(
      adopted.map(async (id) => {
        const res = await fetch(source + '/feed/' + id + '.xml', {
          cache: 'no-cache',
          credentials: 'omit',
          redirect: 'error',
          signal: AbortSignal.timeout(8000),
        })
        if (!res.ok) throw Error(message('Feed unavailable.', '暂时无法读取动态。'))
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
          storage.setItem('zoo:rss:' + id, JSON.stringify(data))
        } catch {}
      }),
    )
    results.forEach((result, i) => {
      const id = adopted[i]
      if (result.status === 'rejected' && state.subscriptions[id]) failed.add(id)
    })
    render()
  }
  // A new adoption can arrive mid-refresh. Finish the current read, then
  // honour the pending change instead of missing the next five-minute window.
  function schedule() {
    clearTimeout(timer)
    if (offline || !directory.length || document.hidden || polling) return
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
  async function refresh(discover = false) {
    render()
    if (offline) return
    if (discover && !polling && nextPull > Date.now()) await updateDirectory().catch(() => {})
    schedule()
  }
  function gallery(enabled) {
    showingGallery = enabled
    hiddenPreviews.clear()
    if (!widget) {
      const url = new URL(location.href)
      if (enabled) url.searchParams.set('gallery', '')
      else url.searchParams.delete('gallery')
      history.replaceState(null, '', url)
    }
    render()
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
    // Migrate in memory. A local folder is written only when its owner makes a change.
    state.subscriptions = adoptions(state.subscriptions)
    if (localFiles && validShape(window.zooPet) && !isCreatorName(window.zooPet.name)) {
      const { name, species, color, sketch } = upgradeStarter(window.zooPet, starterAnimal)
      state.pet = { name, species, color, ...(sketch ? { sketch } : {}) }
    } else if (localFiles) {
      notify(message('Invalid mine.js. Kept your last animal.', 'mine.js 形象无效，已保留原形象'))
    }
    if (snapshot) {
      directory = snapshot.directory
      for (const [id, xml] of Object.entries(snapshot.feeds)) feeds.set(id, readFeed(xml, id))
      return refresh()
    }
    try {
      const response = await fetch(source + '/creators.json', {
        credentials: 'omit',
        cache: 'no-cache',
        redirect: 'error',
        signal: AbortSignal.timeout(6000),
      })
      if (!response.ok) throw Error()
      if (localFiles && response.headers.get('X-Zoo-Offline') === '1') offline = true
      directory = await response.json()
      try {
        if (localFiles && response.headers.get('X-Zoo-Directory') !== 'current') {
          const remembered = JSON.parse(storage.getItem('zoo:directory') || 'null')
          if (remembered?.length) directory = remembered
        }
        storage.setItem('zoo:directory', JSON.stringify(directory))
      } catch {}
    } catch {
      directory = JSON.parse(storage.getItem('zoo:directory') || '[]')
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
        const data = JSON.parse(storage.getItem('zoo:rss:' + id))
        if (data?.posts) feeds.set(id, data)
      } catch {}
    }
    if (offline && state.subscriptions[founder] && !feeds.has(founder)) {
      // The packaged snapshot is a local file. The normal /feed/ routes
      // would ask an online launcher to contact the public library.
      try {
        const snapshot = await fetch('/feed.xml', { credentials: 'omit', redirect: 'error' })
        if (snapshot.ok) feeds.set(founder, readFeed(await snapshot.text(), founder))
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
      if (!id) return state.ability || template(state.pet, language())
      const item = cards.find((c) => c.id === id && c.adopted)
      if (!item) throw Error(message('Adopt this animal first.', '请先领养这只动物。'))
      return { ...(feeds.get(id)?.ability || template(item, language())), revision: item.revision }
    }
    if (path === 'pet') {
      const pet = { ...state.pet, ...data }
      if (pet.sketch === null) delete pet.sketch
      if (
        !validShape(pet) ||
        isCreatorName(pet.name) ||
        Object.keys(data).some((k) => !['name', 'species', 'color', 'sketch'].includes(k))
      )
        throw Error(message('Check your animal’s appearance.', '请检查动物形象。'))
      await persist('mine.js', pet)
      state.pet = pet
    } else if (path === 'adoption') {
      const { target, adopted } = data
      if (!cards.some((c) => c.id === target) || typeof adopted !== 'boolean')
        throw Error(message('Could not update this adoption.', '无法更新领养状态。'))
      const next = { ...state.subscriptions }
      if (adopted) next[target] = 'adopt'
      else delete next[target]
      await persist('subscriptions.js', next)
      state.subscriptions = next
      if (!adopted) {
        if (showingGallery) hiddenPreviews.add(target)
        if (!snapshot) feeds.delete(target)
        failed.delete(target)
        storage.removeItem('zoo:rss:' + target)
      } else {
        nextPull = 0
      }
    } else if (path === 'ability') {
      state.ability = { trigger: data.trigger, prompt: data.prompt, line: data.line }
    } else if (path === 'remove') {
      if (galleryFiles.has(data.target)) hiddenPreviews.add(data.target)
      state.imports = state.imports.filter((p) => p.id !== data.target)
    } else throw Error(message('Unknown local action.', '未知的本地操作。'))
    save()
  }
  // Only the selected starter in an open desktop kit can receive these
  // drafts. Never poll the public site or write a preview to storage.
  async function watchDraft(id, active, receive) {
    if (!localFiles) return
    let last
    while (active()) {
      try {
        const response = await fetch('/preview/' + id, {
          headers: { 'X-Zoo-Local': '1' },
          credentials: 'omit',
          redirect: 'error',
          cache: 'no-store',
          signal: AbortSignal.timeout(2500),
        })
        if (!response.ok) return
        if (response.status === 200) {
          const body = await response.text()
          if (body !== last && active()) {
            last = body
            const { revision, design } = JSON.parse(body)
            if (revision === localScript('mine.js').dataset.revision) receive(design)
          }
        }
      } catch {
        // The local viewer may restart. Manual paste still works.
      }
      if (active()) await new Promise((resolve) => setTimeout(resolve, document.hidden ? 2500 : 700))
    }
  }
  function download(pet = state.pet) {
    const url = URL.createObjectURL(new Blob([edition([pet])], { type: 'text/javascript' }))
    const link = document.createElement('a')
    link.href = url
    link.download = galleryFiles.get(pet.id) || 'sketch.js'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  async function importFile(file) {
    const [item] = await readAnimals(file)
    if (isCreatorName(item.name))
      throw Error(message('This name belongs to the creator.', '这是创作者保留的名字。'))
    // A sketch carries no account or tracking ID. Reopening an identical
    // appearance should leave a single visitor and consume no extra slots.
    if (state.imports.some((a) => sameAppearance(a, item))) return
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
    nextPull = 0
    schedule()
  })
  return {
    start,
    refresh,
    api,
    publicCard,
    download,
    importFile,
    gallery,
    standalone: Boolean(snapshot),
    watchDraft,
    localFiles,
    get petRevision() {
      return localFiles ? localScript('mine.js')?.dataset.revision : undefined
    },
  }
}
