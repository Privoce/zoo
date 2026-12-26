// Run from a downloaded Zoo folder with Node.js 24. No package install.
import { createServer } from 'node:http'
import { constants, readFileSync, renameSync } from 'node:fs'
import { readFile, unlink, writeFile } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { isCreatorName } from './author.js'
import { compileCharacter } from './character.js'
import { galleryIds, localAnimal, localSubscriptions } from './starter.js'

if (process.argv.includes('--help')) {
  console.log('node run.mjs  ·  在本机打开 Zoo。默认端口 4328，PORT=0 可使用随机端口。按 Ctrl+C 停止。')
  process.exit(0)
}

const assets = new Set([
  'acorn.js',
  'artist.js',
  'character.js',
  ...galleryIds.map((id) => id + '.js'),
  'abilities.js',
  'animals.js',
  'app.js',
  'author.js',
  'client.js',
  'companion.js',
  'edition.js',
  'field.js',
  'panels.js',
  'press.js',
  'preview.js',
  'profile.js',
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
for (const { author } of JSON.parse(await read('creators.json'))) register(author.handle)

async function pull(path, feed) {
  try {
    // The caller can only select entries in the Zoo directory. Never follow external redirects.
    const res = await fetch('https://zoo-mcp-library.vercel.app' + path, {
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
    if (path === '/feed/library.xml') {
      for (const match of xml.matchAll(/<zoo:profile\s+handle="([a-z0-9-]{1,39})"/gi)) register(match[1])
    }
    feed.xml = xml
    feed.stale = false
  } catch {
    feed.stale = true
    if (!feed.xml && feed.id === 'creator_suhan1996') feed.xml = await read('feed.xml')
  } finally {
    feed.next = Date.now() + 300000
    feed.pending = null
  }
}

async function saveLocal(req, res, name) {
  const limit = name === 'mine.js' ? 18432 : 65536
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '')) return 415
  if (Number(req.headers['content-length']) > limit) return 413
  let data = Buffer.alloc(0)
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    if (data.length + chunk.length > limit) return 413
    data = Buffer.concat([data, chunk])
  }
  let value
  try {
    value = JSON.parse(data)
  } catch {
    return 400
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 400
  if (name === 'mine.js' && value.sketch === undefined && data.length > 1024) return 413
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

function subscriptionFile(entries) {
  for (const [id, mode] of Object.entries(entries)) {
    if (!/^creator_[a-zA-Z0-9-]{1,39}$/.test(id) || !['follow', 'adopt'].includes(mode)) return
    if (id === 'creator_suhan1996' && mode !== 'follow') return
  }
  return localSubscriptions(entries)
}

function petFile(pet) {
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
    isCreatorName(name) ||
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
  const path = req.url.split('?')[0]
  const send = (code, body, type = 'text/plain') => {
    res.writeHead(code, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy':
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src blob:; connect-src 'self' https:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    })
    res.end(body)
  }
  if (req.headers.host !== host || (req.headers.origin !== undefined && req.headers.origin !== origin))
    return send(403)
  try {
    if (req.method === 'PUT' && editable.has(req.url.slice(1))) {
      if (req.headers.origin !== origin || req.headers['x-zoo-local'] !== '1') return send(403)
      return send(await saveLocal(req, res, req.url.slice(1)))
    }
    if (req.method !== 'GET') return send(405)
    const feed = feeds.get(path)
    if (feed) {
      if (!(feed.next > Date.now())) await (feed.pending ??= pull(path, feed))
      if (feed.stale) res.setHeader('X-Zoo-Feed', 'stale')
      return feed.xml ? send(200, feed.xml, types.xml) : send(503)
    }
    const name =
      path === '/' ? 'viewer.html' : /^\/@[a-z0-9-]{1,39}\/?$/i.test(path) ? 'profile.html' : path.slice(1)
    if (!path.startsWith('/') || !assets.has(name)) return send(404)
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
