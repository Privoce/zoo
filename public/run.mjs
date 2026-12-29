// Run from a downloaded Zoo folder with Node.js 24. No package install.
import { site } from './origins.js'
import { L } from './i18n.js'
import { createServer } from 'node:http'
import { constants, readFileSync, renameSync } from 'node:fs'
import { readFile, unlink, writeFile } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { isCreatorName } from './author.js'
import { compileCharacter } from './character.js'
import { validateDesign } from './design.js'
import { galleryIds, localAnimal, localSubscriptions } from './starter.js'

if (process.argv.includes('--help')) {
  console.log(
    L(
      'node run.mjs [--offline]  ·  Run locally on port 4328. Set PORT=0 for a free port. Press Ctrl+C to stop. Both modes use bundled data. Opening Adopt checks the public catalog.',
      'node run.mjs [--offline]  ·  在本机打开 Zoo。默认端口 4328，PORT=0 可使用随机端口。按 Ctrl+C 停止。两种方式均使用本地数据，打开「领养动物」时检查公共目录。',
    ),
  )
  process.exit(0)
}

const assets = new Set([
  'acorn.js',
  'artist.js',
  'directory.js',
  'zoo-data.js',
  'character.js',
  ...galleryIds.map((id) => id + '.js'),
  'abilities.js',
  'animals.js',
  'app.js',
  'author.js',
  'calls.js',
  'client.js',
  'companion.js',
  'design.js',
  'draft.js',
  'edition.js',
  'field.js',
  'i18n.js',
  'origins.js',
  'panels.js',
  'portable.js',
  'agent-panel.js',
  'press.js',
  'preview.js',
  'profile.js',
  'settings.js',
  'social.js',
  'starter.js',
  'typing.js',
  'updates.js',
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

export const server = createServer(async (req, res) => {
  const host = '127.0.0.1:' + server.address().port
  const origin = 'http://' + host
  const [path] = req.url.split('?')
  const send = (code, body, type = 'text/plain') => {
    res.writeHead(code, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': `default-src 'self'; script-src 'self' ${site}/runtime/; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src blob:; connect-src 'self' ${site}/api/characters ${site}/api/catalog.json ${site}/version.json ${site}/runtime/; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`,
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
