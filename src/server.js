import express from 'express'
import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { loadCatalog } from './catalog.js'
import { creatorFeed, directoryRss, rss } from './library.js'
import { handleCapiMcp, handlePublishedMcp } from './mcp.js'
import { capiPack } from './capi.js'
import { browserParser, capiAssets } from './capi-assets.js'
import { edition } from '../public/edition.js'
import { requestLanguage } from './locale.js'
import { legacySite, site } from '../public/origins.js'

const file = (relative) => fileURLToPath(new URL(relative, import.meta.url))
export const publicOrigin = new URL(process.env.ZOO_ORIGIN || site).origin

// Read only reviewed files. The directory never contains posts, and the same
// feed snapshot backs MCP resource reads and downloadable files.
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
    chinesePack: capiPack(base, creators, 'zh'),
  }
}

export function staticFiles({ base, directory, feeds, pack }) {
  const files = new Map([
    ['creators.json', JSON.stringify(directory)],
    ['feed/library.xml', directoryRss(directory, base)],
    ['health.json', JSON.stringify({ service: 'zoo', ok: true })],
  ])
  for (const [id, feed] of feeds) {
    files.set('feed/' + id + '.xml', rss(feed))
    files.set('feed/' + id + '.json', JSON.stringify(feed))
    files.set('feed/' + id + '.js', edition([feed.author]))
  }
  for (const [name, bytes] of Object.entries(capiAssets(pack))) files.set('capi/' + name, bytes)
  files.set('p5.min.js', files.get('capi/p5.min.js'))
  files.set('acorn.js', browserParser())
  // The MCP App loads the official browser bundle from the same origin as Zoo.
  const sdk = new URL(import.meta.resolve('@modelcontextprotocol/ext-apps/app-with-deps'))
  const license = readFileSync(new URL('../../LICENSE', sdk), 'utf8')
  files.set('mcp-app.js', '/* ' + license + ' */\n' + readFileSync(sdk, 'utf8'))
  return files
}

export function createZoo({ base = 'http://127.0.0.1:4321', hosted = false, creatorsDir, inbox } = {}) {
  const app = express()
  app.disable('x-powered-by')
  const { origin, host, hostname } = new URL(base)
  const creators = loadCatalog(creatorsDir)
  const content = libraryAt(origin, creators)
  const allowed = new Map([[host, { origin, content }]])
  // Keep existing MCP resource IDs and the widget's storage origin on each
  // production host. Never derive public links from untrusted proxy headers.
  if (hosted && (origin === site || origin === legacySite)) {
    const alias = origin === site ? legacySite : site
    allowed.set(new URL(alias).host, { origin: alias, content: libraryAt(alias, creators) })
  }
  if (!hosted && hostname === '127.0.0.1') {
    const local = new URL(origin.replace('127.0.0.1', 'localhost'))
    allowed.set(local.host, { origin: local.origin, content })
  }
  app.use((req, res, next) => {
    const target = allowed.get(req.get('host'))
    if (!target) return res.sendStatus(403)
    res.locals.zooOrigin = target.origin
    res.locals.library = target.content
    res.set({
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src blob:; connect-src 'self' https:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'Permissions-Policy': 'microphone=(), camera=(), geolocation=()',
    })
    next()
  })

  // Vercel serves these exact bytes directly from dist.
  if (!hosted) {
    // Mirror Vercel's anonymous, public widget assets in the local dev server.
    app.get(/^\/(?:[\w.-]+\.js|creators\.json|feed\/[\w-]+\.xml)$/, (req, res, next) => {
      res.set('Access-Control-Allow-Origin', '*')
      next()
    })
    app.get('/@:handle', (_, res) => res.sendFile(file('../public/profile.html')))
    const files = staticFiles(content)
    app.get('/Zoo.html', async (_, res) => {
      const { standalone } = await import('../scripts/standalone.mjs')
      res.attachment('Zoo.html').send(standalone(files))
    })
    for (const [path, bytes] of files) {
      const mime = path.endsWith('.xml') ? 'application/rss+xml' : path.split('.').pop()
      const route = path === 'health.json' ? ['/health', '/health.json'] : '/' + path
      app.get(route, (_, res) => res.type(mime).send(bytes))
    }
    app.use(express.static(file('../public')))
  }

  // In-app browsers can send the referring app's Origin (or "null") when
  // opening a shared link. A document visit may only redirect to Zoo. Keep
  // the host check above and the origin check below for every MCP operation.
  const endpoints = ['/mcp', '/mcp/capi']
  app.get([...endpoints, '/mcp/:id'], (req, res, next) => {
    res.set('Cache-Control', 'no-store').vary('Accept').vary('Sec-Fetch-Mode').vary('Sec-Fetch-Dest')
    const mode = req.get('Sec-Fetch-Mode')
    if ((mode && mode !== 'navigate') || req.get('Accept')?.includes('text/event-stream')) return next()

    // Older webviews omit Fetch Metadata but explicitly prefer HTML.
    // Ambiguous */* reads still get JSON unless this is a document load.
    const document = mode === 'navigate' || req.get('Sec-Fetch-Dest') === 'document'
    const html = ['html', 'application/xhtml+xml']
    const type = req.accepts(document ? [...html, 'json'] : ['json', ...html])
    if (!html.includes(type)) return next()
    if (!req.params.id) return res.redirect('/viewer.html')
    const feed = res.locals.library.feeds.get(req.params.id)
    if (!feed) return res.sendStatus(404)
    return res.redirect('/viewer.html#creator=' + encodeURIComponent(feed.author.author.handle))
  })
  app.use(
    '/mcp',
    (req, res, next) => {
      if (req.get('origin') !== undefined && req.get('origin') !== res.locals.zooOrigin)
        return res.sendStatus(403)
      res.set('Cache-Control', 'no-store')
      if (req.method === 'POST' && !req.is('application/json')) return res.sendStatus(415)
      next()
    },
    express.json({ limit: '24kb', inflate: false }),
  )
  function subscription(req, res) {
    res.vary('Accept-Language')
    const { pack, chinesePack } = res.locals.library
    return requestLanguage(req) === 'zh' ? chinesePack : pack
  }
  app.get(endpoints, (req, res) => {
    if (req.get('accept')?.includes('text/event-stream')) return res.set('Allow', 'POST').sendStatus(405)
    res.json(subscription(req, res).manifest)
  })
  app.all(endpoints, (req, res) => {
    const { directory, base } = res.locals.library
    return handleCapiMcp(req, res, subscription(req, res), { inbox, directory, base })
  })
  app.all('/mcp/:id', (req, res) => {
    const { feeds, base } = res.locals.library
    const feed = feeds.get(req.params.id)
    if (!feed) return res.sendStatus(404)
    return handlePublishedMcp(req, res, feed, base)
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
