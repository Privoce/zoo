import express from 'express'
import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { loadCatalog } from './catalog.js'
import { creatorFeed, directoryRss, rss } from './library.js'
import { characterSubmission } from './character-submission.js'
import { capiPack } from './capi.js'
import { browserParser, releaseSnapshot, capiAssets } from './capi-assets.js'
import { classicScript, releaseFiles } from '../scripts/releases.mjs'
import { edition } from '../public/edition.js'
import { legacySite, site } from '../public/origins.js'
import { launchPages } from './start-guide.js'

const file = (relative) => fileURLToPath(new URL(relative, import.meta.url))
export const publicOrigin = new URL(process.env.ZOO_ORIGIN || site).origin

// Only reviewed content goes into the public site and downloads.
export function library(base, creatorsDir) {
  return libraryAt(base, loadCatalog(creatorsDir))
}

function libraryAt(base, creators) {
  const feeds = new Map()
  for (const { author, animal, posts, ability } of creators) {
    const id = 'creator_' + author.handle
    feeds.set(id, creatorFeed({ ...animal, author, id, posts, ability }, base))
  }
  return {
    base,
    directory: creators.map(({ author, animal }) => ({ author, animal })),
    feeds,
    pack: capiPack(base, creators),
  }
}

export function staticFiles({ base, directory, feeds, pack }) {
  const { guide, home } = launchPages()
  const viewer = readFileSync(file('../public/viewer.html'), 'utf8')
  const files = new Map([
    ['index.html', home],
    ['landing.js', classicScript('home.js')],
    ['start.html', guide],
    ['preview.html', viewer.replace('<main>', '<main data-zoo-preview>')],
    ['creators.json', JSON.stringify(directory)],
    ['feed/library.xml', directoryRss(directory, base)],
    ['health.json', JSON.stringify({ service: 'zoo', ok: true })],
  ])
  const xmlById = {}
  for (const [id, feed] of feeds) {
    xmlById[id] = rss(feed)
    files.set('feed/' + id + '.xml', xmlById[id])
    files.set('feed/' + id + '.json', JSON.stringify(feed))
    files.set('feed/' + id + '.js', edition([feed.author]))
  }
  files.set('api/catalog.json', JSON.stringify({ directory, feeds: xmlById }))
  const { script: snapshot, version } = releaseSnapshot(directory, xmlById)
  files.set('zoo-data.js', snapshot)
  for (const [name, bytes] of Object.entries(capiAssets(pack, snapshot))) {
    files.set(name === 'Zoo.html' ? name : 'capi/' + name, bytes)
  }
  files.set('p5.min.js', files.get('capi/p5.min.js'))
  files.set('acorn.js', browserParser())
  for (const [path, bytes] of releaseFiles(files, version)) files.set(path, bytes)
  // The chat host can embed this as one classic script in its interactive
  // document. Include the same p5, reviewed animals and app as Zoo.html.
  const chat = [files.get('p5.min.js'), snapshot, classicScript('app.js')].join('\n;\n')
  files.set('chat.js', chat.replace(/<\/script/gi, '<\\/script'))
  return files
}

export function createZoo({ base = 'http://127.0.0.1:4321', hosted = false, creatorsDir, inbox } = {}) {
  const app = express()
  app.disable('x-powered-by')
  const { origin, host, hostname } = new URL(base)
  const creators = loadCatalog(creatorsDir)
  // Resolve allowed origins only from configuration, never from proxy headers.
  const allowed = new Map([[host, origin]])
  if (hosted && (origin === site || origin === legacySite)) {
    const alias = origin === site ? legacySite : site
    allowed.set(new URL(alias).host, alias)
  }
  if (!hosted && hostname === '127.0.0.1') {
    const local = new URL(origin.replace('127.0.0.1', 'localhost'))
    allowed.set(local.host, local.origin)
  }
  app.use((req, res, next) => {
    const target = allowed.get(req.get('host'))
    if (!target) return res.sendStatus(403)
    res.locals.zooOrigin = target
    res.set({
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'Permissions-Policy': 'microphone=(), camera=(), geolocation=()',
    })
    next()
  })

  // Vercel serves these exact bytes directly from dist.
  if (!hosted) {
    // Mirror the headers on public assets served directly by Vercel.
    app.get(/^\/(?:[\w.-]+\.js|creators\.json|feed\/[\w-]+\.xml)$/, (req, res, next) => {
      res.set('Access-Control-Allow-Origin', '*')
      next()
    })
    app.get('/runtime/:version/:file', (_, res, next) => {
      res.set({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=31536000, immutable' })
      next()
    })
    app.get(['/api/catalog.json', '/version.json'], (_, res, next) => {
      res.set({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' })
      next()
    })
    // Prefer a readable guide for chat clients explicitly requesting Markdown.
    // The short launch guide keeps the full manual out of a first chat reply.
    const files = staticFiles(libraryAt(origin, creators))
    app.get(['/', '/start'], (req, res) => {
      res.vary('Accept').vary('Accept-Language')
      if (req.get('accept')?.startsWith('text/markdown')) {
        const zh = req.get('accept-language')?.startsWith('zh')
        return res.sendFile(file(zh ? '../public/start.zh.md' : '../public/start.en.md'))
      }
      return res.type('html').send(files.get(req.path === '/' ? 'index.html' : 'start.html'))
    })
    app.get('/@:handle', (_, res) => res.sendFile(file('../public/profile.html')))
    for (const [path, bytes] of files) {
      const mime = path.endsWith('.xml') ? 'application/rss+xml' : path.split('.').pop()
      const route = path === 'health.json' ? ['/health', '/health.json'] : '/' + path
      app.get(route, (_, res) => {
        if (path === 'Zoo.html') res.attachment(path)
        res.type(mime).send(bytes)
      })
    }
    app.use(express.static(file('../public')))
  }

  app.use('/api/characters', characterSubmission({ creators, inbox, hosted }))

  // Let people open previously shared links in a browser. No protocol or
  // submission support on those URLs, including non-browser GET requests.
  app.get(['/mcp', '/mcp/:id'], (req, res, next) => {
    res.set('Cache-Control', 'no-store').vary('Accept').vary('Sec-Fetch-Mode').vary('Sec-Fetch-Dest')
    const mode = req.get('Sec-Fetch-Mode')
    if ((mode && mode !== 'navigate') || req.get('Accept')?.includes('text/event-stream')) return next()
    const document = mode === 'navigate' || req.get('Sec-Fetch-Dest') === 'document'
    const html = ['html', 'application/xhtml+xml']
    const type = req.accepts(document ? [...html, 'json'] : ['json', ...html])
    if (!html.includes(type)) return next()
    return res.redirect('/start')
  })
  app.use((_, res) => res.sendStatus(404))
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    res.sendStatus([400, 413, 415].includes(error.status) ? error.status : 500)
  })
  return { app, close() {} }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.env.PORT || 4321)
  const base = process.env.ZOO_ORIGIN || 'http://127.0.0.1:' + port
  const { app } = createZoo({ base })
  app.listen(port, '127.0.0.1', () => console.log('Zoo · ' + base))
}
