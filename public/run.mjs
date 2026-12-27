// Run from a downloaded Zoo folder with Node.js 24. No package install.
import { site } from './origins.js'
import { L } from './i18n.js'
import { createServer } from 'node:http'
import { constants, readFileSync, renameSync } from 'node:fs'
import { readFile, unlink, writeFile } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { isCreatorName, publicEmail, publicLink } from './author.js'
import { compileCharacter } from './character.js'
import { validateDesign } from './design.js'
import { galleryIds, localAnimal, localDirectory, localSubscriptions } from './starter.js'

if (process.argv.includes('--help')) {
  console.log(
    L(
      'node run.mjs [--offline]  ·  Run Zoo locally on port 4328. Use --offline to skip network updates. Set PORT=0 for a free port. Press Ctrl+C to stop.',
      'node run.mjs [--offline]  ·  在本机打开 Zoo。加 --offline 可关闭网络更新。默认端口 4328，PORT=0 可使用随机端口。按 Ctrl+C 停止。',
    ),
  )
  process.exit(0)
}

const offline = process.argv.includes('--offline')
const assets = new Set([
  'acorn.js',
  'artist.js',
  'directory.js',
  'character.js',
  ...galleryIds.map((id) => id + '.js'),
  'abilities.js',
  'animals.js',
  'app.js',
  'author.js',
  'client.js',
  'companion.js',
  'design.js',
  'edition.js',
  'field.js',
  'i18n.js',
  'origins.js',
  'panels.js',
  'press.js',
  'preview.js',
  'profile.js',
  'settings.js',
  'social.js',
  'starter.js',
  'typing.js',
  'mine.js',
  'subscriptions.js',
  'greeting.js',
  'capi.js',
  'p5.min.js',
  'manifest.json',
  'templates.json',
  'creators.json',
  'feed.xml',
  'index.html',
  'profile.html',
  'viewer.html',
])
const types = {
  js: 'text/javascript',
  html: 'text/html',
  json: 'application/json',
  xml: 'application/rss+xml',
}
const file = (name) => join(import.meta.dirname, name)
const readOptions = { flag: constants.O_RDONLY | constants.O_NOFOLLOW }
const read = (name) => readFile(file(name), readOptions)
const revision = (data) => '"' + createHash('sha256').update(data).digest('hex') + '"'
const editable = new Set(['mine.js', 'subscriptions.js'])
const species = new Set(JSON.parse(await read('templates.json')).map((t) => t.species))
const feeds = new Map([['/feed/library.xml', { marker: '<zoo:directory' }]])
function register(handle) {
  if (!/^[a-z0-9-]{1,39}$/i.test(handle)) return
  const id = 'creator_' + handle
  const path = '/feed/' + id + '.xml'
  if (!feeds.has(path)) feeds.set(path, { id, marker: '<zoo:animal id="' + id + '"' })
}
// This cache travels with the folder. A new bundled directory invalidates
// older snapshots. Never evaluate a cached JS file.
const bundled = await read('creators.json')
const cacheHeader = '// Zoo directory for ' + revision(bundled) + '\n'
let directory = JSON.parse(bundled)
let snapshot = ''
try {
  const cached = (await read('directory.js')).toString()
  if (cached === localDirectory(directory)) {
    snapshot = cacheHeader + cached
  } else if (cached.startsWith(cacheHeader)) {
    const rows = JSON.parse(cached.trimEnd().split('\n').at(-1))
    if (cached === cacheHeader + localDirectory(rows) && validDirectory(rows)) {
      directory = rows
      snapshot = cached
    }
  }
} catch {
  // An old, missing or incomplete cache falls back to the shipped catalog.
}
for (const { author } of directory) register(author.handle)

function validDirectory(rows) {
  if (!Array.isArray(rows)) return false
  const seen = new Set()
  const text = (s, max) => typeof s === 'string' && s.length <= max && !/[\p{Cc}\p{Bidi_Control}]/u.test(s)
  for (const { author, animal } of rows) {
    const { handle, name, bio, email, links } = author
    if (
      typeof handle !== 'string' ||
      !/^[a-z0-9-]{1,39}$/i.test(handle) ||
      seen.has(handle.toLowerCase()) ||
      !name ||
      !text(name, 36) ||
      !text(bio, 140) ||
      (email !== undefined && (!text(email, 254) || !publicEmail.test(email))) ||
      !Array.isArray(links) ||
      links.length > 5 ||
      !links.every(
        (l) => l.title && text(l.title, 36) && text(l.url, 2048) && publicLink(l.url)?.protocol === 'https:',
      ) ||
      !petFile(animal, handle === 'suhan1996')
    )
      return false
    seen.add(handle.toLowerCase())
  }
  return rows.some(({ author }) => author.handle === 'suhan1996')
}

async function updateDirectory(xml) {
  // Only decode Zoo's fixed profile records. Reconstruct JSON from parsed
  // fields rather than copying any source XML to the file:// preview.
  const entities = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", '#13': '\r' }
  const rows = []
  for (const [, id, source] of xml.matchAll(/<zoo:profile handle="([a-z0-9-]{1,39})">([^<]+)<\/zoo:profile>/gi)) {
    const value = JSON.parse(source.replace(/&(lt|gt|amp|quot|apos|#13);/g, (_, k) => entities[k]))
    const { handle, name, bio, email, links } = value.author
    if (handle !== id) throw Error('Mismatched handle')
    rows.push({
      author: { handle, name, bio, email, links: links.map(({ title, url }) => ({ title, url })) },
      animal: value.animal,
    })
  }
  if (rows.length !== xml.split('<zoo:profile').length - 1 || !validDirectory(rows))
    throw Error('Invalid Zoo directory')
  const next = cacheHeader + localDirectory(rows)
  if (snapshot === next) return
  directory = rows
  const paths = new Set(rows.map(({ author }) => '/feed/creator_' + author.handle + '.xml'))
  for (const [path, feed] of feeds) if (feed.id && !paths.has(path)) feeds.delete(path)
  for (const { author } of rows) register(author.handle)
  const temp = file('.zoo-' + randomUUID())
  try {
    await writeFile(temp, next, { flag: 'wx', mode: 0o600 })
    renameSync(temp, file('directory.js'))
    snapshot = next
  } catch {
    // Keep live discovery available when running from a read-only folder.
    snapshot = ''
    await unlink(temp).catch(() => {})
  }
}

async function pull(path, feed) {
  try {
    // The caller can only select entries in the Zoo directory. Never follow external redirects.
    const res = await fetch(site + path, {
      redirect: 'error',
      credentials: 'omit',
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) throw Error()
    const chunks = []
    let size = 0
    for await (const chunk of res.body) {
      size += chunk.length
      if (size > (path === '/feed/library.xml' ? 4194304 : 512000)) throw Error()
      chunks.push(chunk)
    }
    const xml = Buffer.concat(chunks).toString()
    if (/<!DOCTYPE/i.test(xml) || !xml.includes(feed.marker) || !xml.includes('</rss>')) throw Error()
    if (path === '/feed/library.xml') await updateDirectory(xml)
    feed.xml = xml
    feed.stale = false
  } catch {
    feed.stale = true
    if (!feed.xml && feed.id === 'creator_suhan1996') feed.xml = await read('feed.xml')
  } finally {
    feed.next = feed.stale && !feed.id ? 0 : Date.now() + 300000
    feed.pending = null
  }
}

async function readJson(req, limit) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || ''))
    return { error: 415 }
  if (Number(req.headers['content-length']) > limit) return { error: 413 }
  let data = Buffer.alloc(0)
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    if (data.length + chunk.length > limit) return { error: 413 }
    data = Buffer.concat([data, chunk])
  }
  try {
    return { value: JSON.parse(data), size: data.length }
  } catch {
    return { error: 400 }
  }
}

async function saveLocal(req, res, name) {
  const { error, value, size } = await readJson(req, name === 'mine.js' ? 18432 : 65536)
  if (error) return error
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 400
  if (name === 'mine.js' && value.sketch === undefined && size > 1024) return 413
  const text = name === 'mine.js' ? petFile(value) : subscriptionFile(value)
  if (!text) return 400
  const temp = file('.zoo-' + randomUUID())
  await writeFile(temp, text, { flag: 'wx', mode: 0o600 })
  try {
    // Check the exact file the tab loaded, including any edits by the local AI.
    // No await between comparison and rename, so two saves cannot interleave.
    const expected = req.headers['if-match']
    if (expected && expected !== revision(readFileSync(file(name), readOptions))) return 412
    renameSync(temp, file(name))
    res.setHeader('ETag', revision(text))
  } finally {
    await unlink(temp).catch(() => {})
  }
  return 204
}

// Short-lived, per-tab drafts stay in memory. Only Save can change mine.js.
const drafts = new Map()
function forget(id) {
  clearTimeout(drafts.get(id)?.timer)
  drafts.delete(id)
}
async function preview(req, send, origin) {
  if (!/^\/preview\/[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(req.url))
    return send(404)
  const id = req.url.toLowerCase()
  if (req.headers['x-zoo-local'] !== '1') return send(403)
  if (req.method === 'GET') {
    const draft = drafts.get(id)
    if (!draft) return send(204)
    const tag = revision(await read('mine.js'))
    // A newer draft or expiry can arrive during the file read.
    if (drafts.get(id) !== draft) return send(204)
    if (draft.revision !== tag) {
      forget(id)
      return send(204)
    }
    return send(200, draft.body, types.json)
  }
  if (req.method !== 'PUT') return send(405)
  if (req.headers.origin !== origin) return send(403)
  const { error, value } = await readJson(req, 18432)
  if (error) return send(error)
  let design
  try {
    design = validateDesign(value)
  } catch {
    return send(400)
  }
  const tag = revision(readFileSync(file('mine.js'), readOptions))
  if (req.headers['if-match'] !== tag) return send(412)
  forget(id)
  if (drafts.size >= 8) forget(drafts.keys().next().value)
  drafts.set(id, {
    revision: tag,
    body: JSON.stringify({ revision: tag, design }),
    timer: setTimeout(() => forget(id), 120000).unref(),
  })
  return send(204)
}

function subscriptionFile(entries) {
  // Older clients may submit 'follow'. Save every retained entry as 'adopt'.
  for (const [id, mode] of Object.entries(entries)) {
    if (!/^creator_[a-zA-Z0-9-]{1,39}$/.test(id) || !['follow', 'adopt'].includes(mode)) return
  }
  return localSubscriptions(entries)
}

function petFile(pet, founder = false) {
  if (Object.keys(pet).some((k) => !['name', 'color', 'species', 'sketch'].includes(k))) return
  if (pet.sketch !== undefined) {
    try {
      compileCharacter(pet.sketch)
    } catch {
      return
    }
  }
  const { name, species: kind, color } = pet
  if (
    typeof name !== 'string' ||
    !/^[\p{L}\p{M}\p{N} _·-]{1,12}$/u.test(name) ||
    !name.trim() ||
    (founder ? name !== 'Capybara' || pet.sketch !== undefined : isCreatorName(name)) ||
    typeof kind !== 'string' ||
    !species.has(kind) ||
    typeof color !== 'string' ||
    !/^#[\da-f]{6}$/i.test(color)
  )
    return
  return localAnimal({ name, species: kind, color, sketch: pet.sketch })
}

const server = createServer(async (req, res) => {
  const host = '127.0.0.1:' + server.address().port
  const origin = 'http://' + host
  const [path, query] = req.url.split('?')
  const localOnly = offline || new URLSearchParams(query).get('offline') === '1'
  const send = (code, body, type = 'text/plain') => {
    res.writeHead(code, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src blob:; connect-src 'self'${localOnly ? '' : ' https:'}; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`,
    })
    res.end(body)
  }
  if (req.headers.host !== host || (req.headers.origin !== undefined && req.headers.origin !== origin))
    return send(403)
  try {
    if (req.url.startsWith('/preview/')) return await preview(req, send, origin)
    if (req.method === 'PUT' && editable.has(req.url.slice(1))) {
      if (req.headers.origin !== origin || req.headers['x-zoo-local'] !== '1') return send(403)
      return send(await saveLocal(req, res, req.url.slice(1)))
    }
    if (req.method !== 'GET') return send(405)
    const feed = feeds.get(path)
    if (feed) {
      // Offline requests must never enter the refresh path, even on a cold start.
      if (localOnly) {
        res.setHeader('X-Zoo-Feed', 'stale')
        const xml = feed.xml ?? (feed.id === 'creator_suhan1996' ? await read('feed.xml') : null)
        return xml ? send(200, xml, types.xml) : send(503)
      }
      if (!(feed.next > Date.now())) await (feed.pending ??= pull(path, feed))
      if (feed.stale) res.setHeader('X-Zoo-Feed', 'stale')
      return feed.xml ? send(200, feed.xml, types.xml) : send(503)
    }
    const name =
      path === '/' ? 'viewer.html' : /^\/@[a-z0-9-]{1,39}\/?$/i.test(path) ? 'profile.html' : path.slice(1)
    if (!path.startsWith('/') || !assets.has(name)) return send(404)
    if (name === 'creators.json') {
      if (offline) res.setHeader('X-Zoo-Offline', '1')
      res.setHeader('X-Zoo-Directory', 'current')
      return send(200, JSON.stringify(directory), types.json)
    }
    const body = await read(name)
    if (editable.has(name)) {
      const tag = revision(body)
      // Only the editor needs the revision. Offline files stay portable.
      if (req.url === '/' + name + '?edit')
        return send(
          200,
          'document.currentScript.dataset.revision = ' + JSON.stringify(tag) + ';\n' + body,
          types.js,
        )
      res.setHeader('ETag', tag)
    }
    send(200, body, types[name.split('.').pop()])
  } catch (error) {
    send(error.code === 'ENOENT' || error.code === 'ELOOP' ? 404 : 500)
  }
})

server.once('error', (error) => {
  if (error.code !== 'EADDRINUSE') throw error
  server.listen(0, '127.0.0.1')
})
server.once('listening', () => console.log('http://127.0.0.1:' + server.address().port + '/'))
server.listen(Number(process.env.PORT ?? 4328), '127.0.0.1')
