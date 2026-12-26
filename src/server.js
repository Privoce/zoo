import express from 'express'
import { mkdirSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createGame, GameError } from './game.js'
import { loadCreators } from './creators.js'
import { installOAuth } from './oauth.js'
import { rss } from './library.js'
import { handleCapiMcp, handleMcp } from './mcp.js'
import { capiPack } from './capi.js'
import { capiAssets } from './capi-assets.js'

const file = (relative) => fileURLToPath(new URL(relative, import.meta.url))
// A plain link and a Streamable HTTP client can use the same public URL.
// The public route has no session, database or path into the writer server.
export function capiApp(base, local = false) {
  const app = express()
  app.disable('x-powered-by')
  let pack, assets
  app.use('/mcp/capi', (req, res, next) => {
    res.locals.zooOrigin ??= base
    res.set('X-Content-Type-Options', 'nosniff')
    pack ??= capiPack(base)
    next()
  })
  app.get('/mcp/capi', (req, res) => {
    if (req.get('accept')?.includes('text/event-stream')) return res.set('Allow', 'POST').sendStatus(405)
    res.json(pack.manifest)
  })
  app.all('/mcp/capi', express.json({ limit: '24kb' }), (req, res) => handleCapiMcp(req, res, pack))
  if (local)
    app.get('/capi/:name', (req, res) => {
      pack ??= capiPack(base)
      assets ??= capiAssets(pack)
      const name = req.params.name
      if (!Object.hasOwn(assets, name)) return res.sendStatus(404)
      res.type(name.split('.').pop()).send(assets[name])
    })
  return app
}

export function createZoo({ path = ':memory:', base = 'http://127.0.0.1:4321', hosted = false } = {}) {
  const app = express(),
    limits = new Map()
  const origin = new URL(base).origin
  const creators = loadCreators()
  const game = createGame(path, origin, undefined, undefined, { hosted, creators })
  const tick = setInterval(() => {
    for (const [k, v] of limits) if (Date.now() > v.reset) limits.delete(k)
  }, 20000)
  tick.unref()
  function limit(key, max) {
    let info = limits.get(key)
    if (!info || info.reset <= Date.now()) limits.set(key, (info = { reset: Date.now() + 60000, n: 0 }))
    if (++info.n > max) throw new GameError('请求过于频繁，请稍后重试。', 429)
  }
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    const host = req.get('host')
    const allowed = [origin]
    if (new URL(origin).hostname === '127.0.0.1') allowed.push(origin.replace('127.0.0.1', 'localhost'))
    if (
      !allowed.some(
        (x) => new URL(x).host === host && (req.get('origin') === undefined || req.get('origin') === x),
      )
    )
      return res.sendStatus(403)
    res.locals.zooOrigin = allowed.find((x) => new URL(x).host === host)
    res.set({
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src blob:; connect-src 'self' https:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'Permissions-Policy': 'microphone=(), camera=(), geolocation=()',
    })
    next()
  })
  app.get('/p5.min.js', (req, res) => res.sendFile(file('../node_modules/p5/lib/p5.min.js')))
  app.get('/@:handle', (req, res) => res.sendFile(file('../public/profile.html')))
  app.get('/creators.json', (req, res) => res.json(creators))
  app.use(express.static(file('../public'), { index: 'index.html' }))
  const oauth = installOAuth(app, { db: game.db, origin, webAuth: auth('web'), limit })
  app.use(express.json({ limit: '24kb' }))
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.method === 'POST' && !req.is('application/json'))
      return res.status(415).json({ error: '需要 application/json。' })
    limit(req.ip, 1000)
    next()
  })
  app.get('/health', (req, res) => res.json({ ok: true, service: 'zoo' }))
  app.use(capiApp(origin, !hosted))
  app.post('/api/session', (req, res) => {
    limit('new:' + req.ip, 30)
    res.status(201).json(game.register())
  })
  function auth(scope) {
    return (req, res, next) => {
      const token = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '')?.[1] || ''
      req.userId =
        (scope === 'mcp' && req.path === '/mcp' && token && oauth.verify(token)) ||
        game.authenticate(token, scope)
      limit(req.userId, 360)
      req.zoo = game.forUser(req.userId)
      next()
    }
  }
  app.all(['/mcp', '/mcp/:id'], auth('mcp'), (req, res) => {
    if (req.params.id && req.params.id !== req.userId) throw new GameError('此密钥不属于这只动物。', 403)
    return handleMcp(req, res, req.zoo)
  })
  app.get('/catalog.json', (req, res) => res.json({ creators, animals: game.catalog() }))
  app.get('/feed/:id.xml', (req, res) =>
    res.set('Content-Type', 'application/rss+xml; charset=utf-8').send(rss(game.feed(req.params.id))),
  )
  app.get('/feed/:id.json', (req, res) => res.json(game.feed(req.params.id)))
  app.post('/webhook', auth('hook'), (req, res) => {
    if (!req.body?.eventId) throw new GameError('Webhook 需要唯一的 eventId，重试请复用。')
    if (req.body.type !== 'publish') throw new GameError('只支持公开发布链接。')
    const { type, ...post } = req.body
    res.json(req.zoo.publish(post))
  })
  app.use('/api', auth('web'))
  app.get('/api/me', (req, res) => res.json(req.zoo.me()))
  app.get('/api/park', (req, res) => {
    const arg = { code: req.query.code }
    res.json({ ...req.zoo.park(arg), nearby: req.zoo.nearby(arg) })
  })
  app.get('/api/sync', (req, res) => {
    const arg = { code: req.query.code }
    res.json({
      me: req.zoo.me(),
      park: { ...req.zoo.park(arg), nearby: req.zoo.nearby(arg) },
      ...(req.query.library === '0' ? {} : { library: req.zoo.library() }),
    })
  })
  app.get('/api/library', (req, res) => res.json(req.zoo.library()))
  app.get('/api/ability', (req, res) => res.json(req.zoo.ability(req.query.target)))
  app.get('/api/sketch.js', (req, res) => {
    if (Object.keys(req.query).some((k) => k !== 'target')) throw new GameError('只支持导出自己的动物。')
    const data = req.zoo.sketch(req.query.target)
    res.attachment('sketch.js').type('text/javascript').send(data)
  })
  const routes = {
    ability: 'setAbility',
    publish: 'publish',
    unpublish: 'unpublish',
    listing: 'listing',
    subscribe: 'subscribe',
    talk: 'talk',
    space: 'space',
    animal: 'createAnimal',
    pet: 'updatePet',
    credential: 'credential',
    import: 'importPet',
    remove: 'removePet',
    block: 'block',
    move: 'move',
  }
  for (const [route, method] of Object.entries(routes))
    app.post('/api/' + route, (req, res) => res.json(req.zoo[method](req.body)))
  app.use((req, res) => res.status(404).json({ error: '找不到这个入口。' }))
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err)
    const known = err instanceof GameError
    const status = known
      ? err.status
      : err.type === 'entity.too.large'
        ? 413
        : err.type === 'entity.parse.failed'
          ? 400
          : 500
    if (status === 500) console.error('Zoo request failed', err.name, err.code || '')
    if (status === 401)
      res.set(
        'WWW-Authenticate',
        req.path === '/mcp'
          ? 'Bearer resource_metadata="' + origin + '/.well-known/oauth-protected-resource/mcp"'
          : 'Bearer',
      )
    res
      .status(status)
      .json({ error: known ? err.message : status === 500 ? '服务暂时不可用。' : '请求体过大或无效。' })
  })
  return {
    app,
    close() {
      clearInterval(tick)
      game.close()
    },
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.env.PORT || 4321)
  const base = process.env.ZOO_ORIGIN || 'http://127.0.0.1:' + port
  const dir = process.env.ZOO_DATA || file('../data')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const zoo = createZoo({ base, path: dir + '/zoo.sqlite' })
  const server = zoo.app.listen(port, '127.0.0.1', () => console.log('Zoo · ' + base))
  for (const s of ['SIGTERM', 'SIGINT'])
    process.once(s, () => {
      zoo.close()
      server.close()
    })
}
