import { inChatPreview, localDocument, site } from './origins.js'
import { species } from './animals.js'
import { compileCharacter } from './character.js'
import { L as message, language } from './i18n.js'
import { imageLimit, isPostImage } from './preview.js'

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
import { isCreatorName, publicEmail, publicLink } from './author.js'
import { capiId as founder, personalTemplate, template } from './abilities.js'
import { validateAbility } from './companion.js'
import { createPortable, embeddedPortable, restorePortable } from './portable.js'
import { edition, playerMarker } from './edition.js'

const key = 'zoo:local:v1'
const sourceKey = 'zoo:file:v1'
const sourceVersion = 'zoo:file-release:v1'
const galleryFiles = new Map(galleryIds.map((id) => ['creator_' + galleryHandle(id), id + '.js']))
const fresh = () => ({ pet: { ...starterAnimal }, subscriptions: { [founder]: 'adopt' }, imports: [] })

// Older downloads kept opt-outs only in this browser. Carry one forward once,
// only for the same animal and the default adoption.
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

// Only the inert JSON block is editable. Drawings still pass through the
// same bounded interpreter as imported sketches and pasted AI replies.
export function standaloneData(text) {
  if (typeof text !== 'string' || text.length > 128 * 1024) return
  try {
    const data = JSON.parse(text)
    const { pet, subscriptions } = data
    if (
      Object.keys(data).length !== 2 ||
      !validShape(pet) ||
      isCreatorName(pet.name) ||
      Object.keys(pet).some((k) => !['name', 'species', 'color', 'sketch'].includes(k)) ||
      !subscriptions ||
      typeof subscriptions !== 'object' ||
      Array.isArray(subscriptions)
    )
      return
    const selected = adoptions(subscriptions)
    if (Object.keys(selected).length !== Object.keys(subscriptions).length) return
    return { pet: upgradeStarter(pet, starterAnimal), subscriptions: selected }
  } catch {
    // A partially edited file must not prevent the saved Zoo from opening.
  }
}

const plainText = (value, limit) =>
  typeof value === 'string' && value.length <= limit && !/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u.test(value)

function inlineImage(image, alt, altZh) {
  if (!isPostImage(image)) return
  return {
    image,
    ...(alt && plainText(alt, 180) && { imageAlt: alt.trim() }),
    ...(altZh && plainText(altZh, 180) && { imageAltZh: altZh.trim() }),
  }
}

// A private preview can carry one reading pick from the user's chat.
// Never accept an author, drawing, ability or instructions from a story.
export function readLocalRepost(text) {
  if (typeof text !== 'string' || text.length > 4096 + (imageLimit * 4) / 3) return
  try {
    const data = JSON.parse(text)
    const { title, summary, publishedAt } = data
    const url = typeof data.url === 'string' && publicLink(data.url)
    if (
      Object.keys(data).some(
        (key) => !['title', 'summary', 'publishedAt', 'url', 'image', 'imageAlt'].includes(key),
      ) ||
      url?.protocol !== 'https:' ||
      !plainText(title, 68) ||
      !title.trim() ||
      !plainText(summary, 320) ||
      !summary.trim() ||
      typeof publishedAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(publishedAt)
    )
      return
    const at = Date.parse(publishedAt)
    if (!Number.isFinite(at) || new Date(at).toISOString().slice(0, 10) !== publishedAt) return
    return {
      id: 'local:capybara',
      local: true,
      title: title.trim(),
      summary: summary.trim(),
      ...inlineImage(data.image, data.imageAlt),
      domain: url.host,
      url: url.href,
      at,
      category: 'news',
    }
  } catch {
    // Malformed AI output should leave the bundled story and saved Zoo intact.
  }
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
    const localized = (key) => item.getElementsByTagNameNS('urn:zoo:animal', key)[0]?.textContent?.trim()
    // Older feeds use the domain as a placeholder description.
    const summary = text('description')
    const titleZh = localized('titleZh')
    const summaryZh = localized('summaryZh')
    const picture = item.getElementsByTagNameNS('urn:zoo:animal', 'image')[0]
    posts.set(guid, {
      id: id + '/' + guid,
      at,
      url: url.href,
      title: text('title') || url.host,
      ...(summary && summary !== url.host && plainText(summary, 320) && { summary }),
      ...(titleZh && plainText(titleZh, 68) && { titleZh }),
      ...(summaryZh && plainText(summaryZh, 320) && { summaryZh }),
      ...inlineImage(picture?.textContent?.trim(), picture?.getAttribute('alt'), picture?.getAttribute('altZh')),
      domain: url.host,
      category: text('category'),
    })
    if (posts.size === 60) break
  }
  const meta = doc.getElementsByTagNameNS('urn:zoo:animal', 'ability')[0]
  const ability = meta && id !== founder ? validateAbility(JSON.parse(meta.textContent)) : undefined
  return { animal: validShape(animal) ? animal : null, posts: [...posts.values()], ability }
}

const catalogKey = 'zoo:catalog:v1'
const catalogLimit = 4 * 1024 * 1024

// Recheck downloaded data and local cache entries before replacing the
// bundled copy. Reject an incomplete refresh as a unit, including bad feeds.
function parseCatalog({ directory, feeds }) {
  if (!Array.isArray(directory) || !feeds || Object.keys(feeds).length !== directory.length)
    throw Error('Incomplete Zoo catalog')
  const handles = new Set()
  const parsed = new Map()
  for (const { author, animal } of directory) {
    const { handle, name, bio, email, links } = author
    const id = 'creator_' + handle
    if (
      typeof handle !== 'string' ||
      handle.length > 39 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(handle) ||
      handles.has(handle.toLowerCase()) ||
      !name ||
      !plainText(name, 36) ||
      !plainText(bio, 140) ||
      (email !== undefined && (!plainText(email, 254) || !publicEmail.test(email))) ||
      !Array.isArray(links) ||
      links.length > 5 ||
      !links.every(
        (link) =>
          link.title &&
          plainText(link.title, 36) &&
          plainText(link.url, 2048) &&
          publicLink(link.url)?.protocol === 'https:',
      ) ||
      !validShape(animal) ||
      Object.keys(animal).some((key) => !['name', 'species', 'color', 'sketch'].includes(key)) ||
      (id === founder ? animal.name !== 'Capybara' || animal.sketch !== undefined : isCreatorName(animal.name)) ||
      typeof feeds[id] !== 'string'
    )
      throw Error('Invalid Zoo profile')
    const feed = readFeed(feeds[id], id)
    if (!feed.animal || !sameAppearance(animal, feed.animal)) throw Error('Mismatched Zoo feed')
    handles.add(handle.toLowerCase())
    parsed.set(id, feed)
  }
  if (!parsed.has(founder)) throw Error('Missing Zoo founder')
  return { directory, feeds: parsed }
}

// Refreshing an old download should work offline again on the next launch.
// A newer download has its own version and supersedes the previous cache.
export function cachedCatalog(storage) {
  try {
    const item = JSON.parse(storage.getItem(catalogKey))
    if (item && (!window.zooSnapshot || item.version === window.zooSnapshotVersion)) return parseCatalog(item)
  } catch {
    // Fall back to the bundle if browser storage is blocked or damaged.
  }
}

export function client({ change, notify, storage = localStorage, onRestore = () => {} }) {
  const localScript = (name) => document.querySelector('script[src="./' + name + '?edit"]')
  const localFiles = location.hostname === '127.0.0.1' && Boolean(localScript('mine.js'))
  const chatPreview = inChatPreview()
  const standalone = localDocument() || chatPreview
  const pick =
    standalone &&
    readLocalRepost(document.querySelector('script#zoo-repost[type="application/json"]')?.textContent)
  const snapshot = window.zooSnapshot
  // Every visitor receives the same reviewed artwork and posts. Adoptions
  // only select entries in memory, including when the device is offline.
  const cached = cachedCatalog(storage)
  let directory =
    cached?.directory ??
    (Array.isArray(snapshot?.directory) && snapshot.directory.length
      ? snapshot.directory
      : [
          {
            author: { handle: 'suhan1996', name: 'Han Su' },
            animal: { name: 'Capybara', species: 'capybara', color: species.capybara[1] },
          },
        ])
  let state = fresh(),
    showingGallery = new URLSearchParams(location.search).has('gallery'),
    cards = []
  const hiddenPreviews = new Set()
  let feeds = cached?.feeds ?? new Map()
  if (!cached)
    for (const [id, xml] of Object.entries(snapshot?.feeds ?? {})) {
      try {
        feeds.set(id, readFeed(xml, id))
      } catch {
        // A damaged feed must not prevent the other animals or local saves loading.
      }
    }
  function save(target = key, value = state) {
    const data = JSON.stringify(value)
    try {
      storage.setItem(target, data)
    } catch (error) {
      // A replaceable catalog must never crowd out personal edits or adoptions.
      if (error.name !== 'QuotaExceededError' || !storage.getItem(catalogKey)) throw error
      storage.removeItem(catalogKey)
      storage.setItem(target, data)
    }
  }
  const load = () => {
    try {
      const raw = storage.getItem(key)
      if (raw === null) return 'empty'
      const stored = JSON.parse(raw)
      if (
        validShape(stored?.pet) &&
        !isCreatorName(stored.pet.name) &&
        stored.subscriptions &&
        Array.isArray(stored.imports)
      ) {
        state = stored
        if (!localFiles) state.pet = upgradeStarter(state.pet, starterAnimal)
        return 'loaded'
      }
    } catch {}
    return 'invalid'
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
    pet.revision = JSON.stringify(['mine', state.ability || personalTemplate()])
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
        feedState: feeds.has(id) ? 'ready' : 'stale',
        listed: true,
        galleryFile: galleryFiles.get(id),
        feed: site + '/feed/' + id + '.xml',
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
    posts.sort((a, b) => b.at - a.at)
    const capybara = pick && cards.find((a) => a.id === founder && a.adopted)
    if (capybara) {
      // The latest request wins, even if the article itself is older.
      const duplicate = posts.findIndex((p) => p.author.id === founder && p.url === pick.url)
      if (duplicate >= 0) posts.splice(duplicate, 1)
      posts.unshift({ ...pick, author: capybara })
    }
    change({
      code: 'me',
      me: { pet, hasAnimal: true, ability: state.ability, sketchAuthor: sketchAuthor(pet) },
      park: { mine: true, animals, nearby: [] },
      library: {
        animals: [{ ...pet, listed: false }, ...cards],
        posts,
        gallery: showingGallery,
      },
    })
  }
  // Only the Adopt panel triggers a refresh. The request is identical for
  // every visitor regardless of the animal, author or posts they look at.
  let lastRequest = 0
  async function refreshLibrary() {
    const request = ++lastRequest
    const base = localFiles || standalone ? site : location.origin
    try {
      const response = await fetch(base + '/api/catalog.json', {
        method: 'GET',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok || Number(response.headers.get('content-length')) > catalogLimit) return false
      const text = await response.text()
      if (request !== lastRequest || text.length > catalogLimit) return false
      const catalog = JSON.parse(text)
      const next = parseCatalog(catalog)
      directory = next.directory
      feeds = next.feeds
      try {
        storage.setItem(
          catalogKey,
          JSON.stringify({ version: window.zooSnapshotVersion, directory, feeds: catalog.feeds }),
        )
      } catch {
        // Still usable in memory if the browser has no room for a cache.
      }
      render()
      return true
    } catch {
      return false
    }
  }
  function gallery(enabled) {
    showingGallery = enabled
    hiddenPreviews.clear()
    const url = new URL(location.href)
    if (enabled) url.searchParams.set('gallery', '')
    else url.searchParams.delete('gallery')
    history.replaceState(null, '', url)
    render()
  }
  async function start({ deferSave = false } = {}) {
    const saved = load()
    const file = localDocument()
    let source
    if (file && saved !== 'invalid') {
      const block = document.querySelector('script#zoo-data[type="application/json"]')
      source = standaloneData(block?.textContent)
      if (source) {
        // Compare with the last file version, not the browser save. Editing
        // one section on disk leaves in-app changes to the other intact.
        const previous = saved === 'loaded' && standaloneData(storage.getItem(sourceKey))
        const baseline = previous || fresh()
        // An official replacement contains the starter seed again. Never
        // mistake a fresh release for a request to reset a personal Zoo.
        const originalSeed =
          storage.getItem(sourceVersion) !== window.zooBaseRelease &&
          sameAppearance(source.pet, starterAnimal) &&
          Object.keys(source.subscriptions).length === 1 &&
          source.subscriptions[founder] === 'adopt'
        if (!originalSeed && !sameAppearance(source.pet, baseline.pet)) state.pet = source.pet
        const ids = (entries) => Object.keys(entries).sort().join(',')
        if (!originalSeed && ids(source.subscriptions) !== ids(baseline.subscriptions))
          state.subscriptions = source.subscriptions
      } else if (block) {
        notify(message('Check the zoo-data JSON in Zoo.html.', '请检查 Zoo.html 中的 zoo-data JSON。'))
      }
    }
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
    // An isolated host can supply a private sidecar. A stale embedded
    // snapshot must never overwrite changes already made in this preview.
    if (chatPreview && saved === 'empty') {
      try {
        const seed = embeddedPortable(document)
        if (seed) restore(seed, false)
      } catch {
        notify(
          message(
            'Couldn’t load Zoo-state.json. Check your private save.',
            '无法读取 Zoo-state.json，请检查存档。',
          ),
        )
      }
    }
    // Migrate in memory. A local folder is written only when its owner makes a change.
    state.subscriptions = adoptions(state.subscriptions)
    if (localFiles && validShape(window.zooPet) && !isCreatorName(window.zooPet.name)) {
      const { name, species, color, sketch } = upgradeStarter(window.zooPet, starterAnimal)
      state.pet = { name, species, color, ...(sketch ? { sketch } : {}) }
    } else if (localFiles) {
      notify(message('Invalid mine.js. Kept your last animal.', 'mine.js 形象无效，已保留原形象'))
    }
    // Opening a preview link may read a profile but must not write it.
    // Leave even an unreadable file save intact in case it can be recovered.
    if (!deferSave && !(file && saved === 'invalid')) {
      save()
      if (source) {
        try {
          save(sourceKey, source)
          if (window.zooBaseRelease) storage.setItem(sourceVersion, window.zooBaseRelease)
        } catch {
          notify(message('Couldn’t remember this file version.', '无法保存此文件版本。'))
        }
      }
    }
    render()
  }
  function restore(data, redraw = true) {
    if (localFiles) throw Error(message('Import this save in Zoo.html.', '请在 Zoo.html 中导入存档。'))
    state = restorePortable(data, { storage, previous: state })
    onRestore(data.preferences)
    if (redraw) render()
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
      if (!id || id === 'mine')
        return {
          ...(state.ability || personalTemplate(language())),
          revision: JSON.stringify(['mine', state.ability || personalTemplate()]),
        }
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
      if (!adopted && showingGallery) hiddenPreviews.add(target)
    } else if (path === 'ability') {
      state.ability = validateAbility(data)
    } else if (path === 'remove') {
      if (galleryFiles.has(data.target)) hiddenPreviews.add(data.target)
      state.imports = state.imports.filter((p) => p.id !== data.target)
    } else throw Error(message('Unknown local action.', '未知的本地操作。'))
    save()
  }
  // Only the selected starter in an open desktop kit can receive these
  // drafts. Never poll the public site or write a preview into the saved Zoo.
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
  return {
    start,
    portable: (sound) => createPortable({ state, storage, language: language(), sound }),
    restore,
    refresh: render,
    refreshLibrary,
    api,
    publicCard,
    download,
    importFile,
    gallery,
    standalone,
    chatPreview,
    watchDraft,
    localFiles,
    get petRevision() {
      return localFiles ? localScript('mine.js')?.dataset.revision : undefined
    },
  }
}
