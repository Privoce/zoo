import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer, request } from 'node:http'
import { test } from 'node:test'
import { Script } from 'node:vm'
import { unzipSync } from 'fflate'
import { site } from '../public/origins.js'
import { browserSnapshot } from '../src/capi-assets.js'
import { guestCard } from '../src/guest.js'
import { createInbox } from '../src/inbox.js'
import { createZoo } from '../src/server.js'

const endpoint = '/api/characters'
const author = { name: 'River' }
const animal = { name: 'Kite', species: 'cat', color: '#AAbbCC' }
const input = { author, animal, confirmPublic: true }
const sketch = 'function drawAnimal(p,z){ p.circle(0,0,60) }'

async function serve(t, inbox, hosted = true) {
  const http = createServer().listen(0, '127.0.0.1')
  await once(http, 'listening')
  t.after(() => http.close())
  const base = 'http://127.0.0.1:' + http.address().port
  http.on('request', createZoo({ base, hosted, inbox }).app)
  const get = (path, init) => fetch(base + path, init)
  function post(data = input, headers = {}) {
    return get(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: typeof data === 'string' ? data : JSON.stringify(data),
    })
  }
  return { base, get, post }
}

test('only a confirmed character is queued, with anonymous, idempotent acknowledgments', async (t) => {
  let saved
  const inbox = createInbox({
    async read() {
      return structuredClone(saved)
    },
    async save(state) {
      saved = { state }
      return true
    },
  })
  const { base, post } = await serve(t, inbox)
  const card = guestCard({ author, animal })
  const handle = card.author.handle
  for (const origin of [base, 'null', 'http://127.0.0.1:4328', site]) {
    const response = await post(input, { origin })
    assert.equal(response.status, 202)
    assert.equal(response.headers.get('access-control-allow-origin'), origin)
    assert.equal(response.headers.get('access-control-allow-credentials'), null)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.headers.get('set-cookie'), null)
    assert.deepEqual(await response.json(), { state: 'queued', handle })
  }
  assert.deepEqual(saved.state.pending, [card])
  assert.equal(saved.state.count, 1)
  assert.ok(await inbox.ack(handle, 123))
  const retry = await post()
  assert.equal(retry.status, 200)
  assert.deepEqual(await retry.json(), { state: 'review', handle })
  assert.deepEqual(saved.state.pending, [])
  for (const name of ['栗子', 'Wren', 'Pulse']) {
    const response = await post({ ...input, animal: { ...animal, name, sketch } })
    assert.equal(response.status, 202)
  }
  const limited = await post({ ...input, animal: { ...animal, name: 'Leaf' } })
  assert.equal(limited.status, 429)
  assert.deepEqual(await limited.json(), { state: 'limited' })
  assert.equal(saved.state.pending.length, 3)
  assert.equal(saved.state.pending[0].animal.sketch, sketch)
})

test('unconfirmed drafts, excessive payloads, other private data and unapproved drawings are rejected', async (t) => {
  let count = 0
  const { post } = await serve(t, {
    submit() {
      count++
    },
  })
  for (const value of [
    '{',
    [],
    { author, animal },
    { ...input, confirmPublic: false },
    { ...input, confirmPublic: 'yes' },
    { ...input, subscriptions: [] },
    { ...input, posts: [] },
    { ...input, author: { ...author, email: 'private@example.org' } },
    { ...input, author: { ...author, bio: '' } },
    { ...input, author: { ...author, links: [] } },
    { ...input, author: { name: 'Han Su' } },
    { ...input, author: { name: 'X'.repeat(37) } },
    { ...input, animal: { ...animal, ability: 'wake up' } },
    { ...input, animal: { ...animal, sketch: 'function drawAnimal(p,z){fetch("https://example.org/")}' } },
    { ...input, animal: { ...animal, sketch: sketch + ' '.repeat(8193) } },
  ]) {
    const response = await post(value)
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), { state: 'invalid' })
  }
  assert.equal((await post(input, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await post(input, { 'content-encoding': 'gzip' })).status, 415)
  assert.equal((await post(JSON.stringify(input) + ' '.repeat(25000))).status, 413)
  assert.equal(count, 0)
})

test('only same-origin, official site, offline file and loopback browser clients can send a drawing', async (t) => {
  let count = 0
  const { base, get, post } = await serve(t, {
    submit() {
      count++
    },
  })
  const options = (origin) =>
    get(endpoint, {
      method: 'OPTIONS',
      headers: {
        origin,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type',
      },
    })
  for (const origin of [base, 'null', 'http://127.0.0.1:65535', site]) {
    const response = await options(origin)
    assert.equal(response.status, 204)
    assert.equal(response.headers.get('access-control-allow-origin'), origin)
    assert.equal(response.headers.get('access-control-allow-methods'), 'POST')
    assert.equal(response.headers.get('access-control-allow-headers'), 'Content-Type')
    assert.equal(response.headers.get('access-control-allow-credentials'), null)
    assert.match(response.headers.get('vary'), /Origin/)
  }
  for (const origin of [
    'https://example.org',
    site + '.example.org',
    'http://127.0.0.1:90000',
    'http://127.0.0.1:4328.example.org',
  ]) {
    for (const response of [await options(origin), await post(input, { origin })]) {
      assert.equal(response.status, 403)
      assert.equal(response.headers.get('access-control-allow-origin'), null)
    }
  }
  const req = request(base + endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      host: 'example.org',
      'x-forwarded-host': new URL(base).host,
      origin: site,
    },
  })
  req.end(JSON.stringify(input))
  const [response] = await once(req, 'response')
  response.resume()
  assert.equal(response.statusCode, 403)
  assert.equal(count, 0)
})

test('the hosted rate limiter receives only the platform address and the client receives no private keys', async (t) => {
  const calls = []
  for (const hosted of [true, false]) {
    const { post } = await serve(
      t,
      {
        submit(card, address) {
          calls.push(address)
          return { state: 'queued', feedKey: 'private' }
        },
      },
      hosted,
    )
    const response = await post(input, {
      'x-vercel-forwarded-for': '192.0.2.11, 192.0.2.12',
      'x-forwarded-for': '192.0.2.99',
    })
    assert.deepEqual(await response.json(), {
      state: 'queued',
      handle: guestCard({ author, animal }).author.handle,
    })
  }
  assert.deepEqual(calls, ['192.0.2.11', '127.0.0.1'])
})

test('a disabled or unavailable inbox reports no delivery and exposes no diagnostics', async (t) => {
  for (const inbox of [
    undefined,
    {
      async submit() {
        throw Error('private message')
      },
    },
  ]) {
    const { post } = await serve(t, inbox)
    const response = await post()
    assert.equal(response.status, 503)
    assert.deepEqual(await response.json(), { state: 'unavailable' })
  }
})

test('old browser links point to start and there are no other data endpoints or protocol assets', async (t) => {
  const { get, base } = await serve(t, undefined, false)
  for (const path of ['/mcp', '/mcp/capi', '/mcp/creator_suhan1996']) {
    const navigation = request(base + path, { headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' } })
    navigation.end()
    const [html] = await once(navigation, 'response')
    html.resume()
    assert.equal(html.statusCode, 302)
    assert.equal(html.headers.location, '/start')
    assert.equal((await get(path, { headers: { accept: 'application/json' } })).status, 404)
    assert.equal((await get(path, { headers: { accept: 'text/event-stream' } })).status, 404)
  }
  for (const path of ['/mcp', '/mcp/capi', '/api/status', '/api/share', '/webhook', '/api/characters/extra']) {
    assert.equal((await get(path, { method: 'POST' })).status, 404)
  }
  assert.equal((await get(endpoint)).status, 405)
  assert.equal((await get('/mcp-app.js')).status, 404)
  const start = await get('/start')
  assert.equal(start.status, 200)
  assert.match(start.headers.get('content-security-policy'), /connect-src 'self';/)
})

test('historical design fragments open the same viewer without putting the drawing in a request', async (t) => {
  const { base, get } = await serve(t, undefined, false)
  const preview = await get('/preview.html')
  assert.equal(preview.status, 200)
  assert.match(preview.headers.get('content-type'), /text\/html/)
  const viewer = await (await get('/viewer.html')).text()
  const html = await preview.text()
  assert.match(html, /<main data-zoo-preview>/)
  assert.equal(html.replace('<main data-zoo-preview>', '<main>'), viewer)
  const entry = new Script(await (await get('/design-entry.js')).text())
  const hash = '#design=1&name=' + encodeURIComponent('栗子') + '&sketch=' + encodeURIComponent(sketch)
  for (const path of ['/', '/start', '/start/']) {
    const page = await (await get(path)).text()
    const source = page.match(/<script src="([^"]*design-entry\.js)"><\/script>/)?.[1]
    assert.equal(new URL(source, base + path).href, base + '/design-entry.js')
    const destinations = []
    const location = { protocol: 'https:', hash, replace: (url) => destinations.push(url) }
    const callbacks = {}
    const window = { addEventListener: (name, callback) => (callbacks[name] = callback) }
    entry.runInNewContext({ location, window })
    const expected = '/preview.html' + hash
    assert.deepEqual(destinations, [expected])
    for (location.hash of ['', '#zh', '#creator=suhan1996', '#other=1&design=1']) callbacks.hashchange()
    assert.deepEqual(destinations, [expected])
    location.hash = hash
    callbacks.hashchange()
    assert.deepEqual(destinations, [expected, expected])
  }
})

test('the homepage and setup link deliver the same local-only guide to chat readers', async (t) => {
  const { get } = await serve(t, undefined, false)
  function checkLaunch(guide) {
    const local = '~/Zoo/Zoo.html'
    const download = 'https://zoo.voce.chat/Zoo.html'
    assert.ok(guide.includes(local) && guide.includes(download))
    assert.ok(guide.indexOf(download) < guide.indexOf(local), 'Start with the official file for a new user')
    assert.match(guide, /starts with no files|新用户没有现成文件/)
    assert.match(guide, /overwrite files|覆盖文件/)
    assert.match(guide, /Do not ask for an upload or recreate|不要要求上传文件或自行仿制/)
    assert.match(guide, /Never install or upgrade anything|不要安装或升级任何软件/)
    assert.match(guide, /server|不启动服务/)
    assert.doesNotMatch(guide, /node (?:--version|\w+\.mjs)|127\.0\.0\.1|localhost|capi\.zip/i)
    assert.doesNotMatch(guide, /viewer\.html|#design=1|npm (?:ci|install)|brew install|nvm install/)
  }
  for (const lang of ['zh-CN', 'en-US']) {
    const reply = await get('/start', {
      headers: { accept: 'text/markdown, text/html;q=0.8', 'accept-language': lang },
    })
    assert.match(reply.headers.get('content-type'), /text\/markdown/)
    assert.match(reply.headers.get('vary'), /Accept-Language/)
    const guide = await reply.text()
    assert.ok(guide.includes(lang === 'zh-CN' ? '打开 Zoo' : 'Start Zoo'))
    const zh = lang === 'zh-CN'
    checkLaunch(guide)
    assert.match(guide, /ChatGPT.*(?:iPhone|Android)|iPhone.*ChatGPT/)
    assert.ok(guide.includes(zh ? '预览' : 'Preview'))
    assert.ok(guide.includes(zh ? '附件' : 'attach'))
    assert.ok(
      guide.includes(zh ? '第一次回复就直接在对话里展示可玩的 Zoo' : 'playable Zoo directly in your first reply'),
    )
    assert.ok(guide.includes(zh ? '用官方代码的副本适配' : 'adapt a copy of the official code'))
    assert.ok(guide.includes(zh ? '保持原文件不变' : 'original bytes unchanged'))
    assert.ok(guide.includes(zh ? '内存保存本次会话' : 'session memory'))
    for (const part of [
      'https://zoo.voce.chat/chat.js',
      '<main data-zoo-chat>',
      'touch-action:none',
      'p5.js',
      'CDN',
    ])
      assert.ok(guide.includes(part), part)
    assert.ok(guide.includes(zh ? '不要用绘图、截图或示例页面替代' : 'Never substitute'))
    assert.doesNotMatch(guide, /starter\.png|chat-preview|```html|<svg|临时预览|Temporary preview/i)
    const home = await get('/', { headers: { accept: 'text/markdown', 'accept-language': lang } })
    assert.equal(await home.text(), guide)
    const direct = await get(zh ? '/start.zh.md' : '/start.en.md')
    assert.match(direct.headers.get('content-type'), /text\/markdown/)
    assert.equal(await direct.text(), guide)
    assert.ok(guide.includes(zh ? '沿用同一个标签页' : 'Reuse that tab for edits'))
    assert.ok(guide.includes(zh ? '粘贴 Markdown' : 'paste Markdown'))
    assert.ok(guide.includes(zh ? '不要启动外部浏览器' : 'Don’t launch an external browser'))
    assert.ok(guide.includes(zh ? '远程沙盒' : 'remote sandbox'))
    assert.ok(guide.includes(zh ? '恢复草稿' : 'restores the draft'))
    for (const requirement of [
      'Zoo-state.json',
      '<script type="application/json" id="zoo-state">',
      '\\u003c',
      zh ? '导出 Zoo-state.json' : 'Export Zoo-state.json',
      zh ? '导入 Zoo-state.json' : 'Import Zoo-state.json',
      zh ? '已有本地存档优先' : 'Existing local saves take precedence',
      zh ? '仅领养' : 'Just adopt',
      zh ? '复制到对话' : 'Copy for chat',
      zh ? '复制定时任务请求' : 'Copy schedule request',
    ])
      assert.ok(guide.includes(requirement), requirement)
    for (const cue of ['capi capi', '#greet', '`return`', zh ? '上一条助手回复' : 'preceding assistant reply'])
      assert.ok(guide.includes(cue), cue)
    assert.doesNotMatch(guide, /greeting\.js|session\.mjs|hook|submit/i)
  }
  const page = await get('/start', { headers: { accept: 'text/html,*/*' } })
  const html = await page.text()
  assert.match(html, /id="start-guide"/)
  assert.doesNotMatch(html.replace('<script src="/design-entry.js"></script>', ''), /<script|<iframe/i)
  assert.match(html, /&lt;script type="application\/json" id="zoo-data"/)
  assert.match(html, /ChatGPT on iPhone/)
  const homepage = await (await get('/')).text()
  for (const body of [html, homepage]) assert.ok(body.includes('start.en.md') && body.includes('start.zh.md'))
  assert.doesNotMatch(html, /id="preview"|&lt;svg|starter\.png|<pre>|<img/i)
  for (const path of ['/starter.png', '/examples/chat-preview.html']) assert.equal((await get(path)).status, 404)
  assert.doesNotMatch(homepage, /id="(?:preview|old-save|apps)"|&lt;svg|<footer|<a\s/i)
  assert.match(homepage, /Copy prompt/)
  assert.doesNotMatch(homepage, /<details>|Copy full prompt|Zoo-state\.json|data-zoo-chat|chat\.js/)
  checkLaunch(html)
  assert.match(html, /built-in browser/)
  assert.match(html, /不要启动外部浏览器/)
  const module = await get('/chat.js', { headers: { origin: 'null' } })
  assert.equal(module.status, 200)
  assert.match(module.headers.get('content-type'), /javascript/)
  assert.equal(module.headers.get('access-control-allow-origin'), '*')
  assert.equal(module.headers.get('set-cookie'), null)
  const script = await module.text()
  assert.ok(script.startsWith(await (await get('/p5.min.js')).text()))
  assert.ok(script.includes(await (await get('/zoo-data.js')).text()))
  assert.ok(!/<\/script/i.test(script), 'Safe to embed in one script element')
  assert.doesNotThrow(() => new Script(script), 'The preview must work without module support')
  assert.match(await (await get('/robots.txt')).text(), /Allow: \//)
})

test('the public catalog refresh is uncached and mirrors both bundled catalog snapshots', async (t) => {
  const { get } = await serve(t, undefined, false)
  const response = await get('/api/catalog.json', { headers: { origin: 'null' } })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('access-control-allow-origin'), '*')
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('set-cookie'), null)
  const snapshot = await response.json()
  const script = await (await get('/zoo-data.js')).text()
  const archive = unzipSync(new Uint8Array(await (await get('/capi/capi.zip')).arrayBuffer()))
  assert.equal(Buffer.from(archive['zoo-data.js']).toString(), script)
  const directory = await (await get('/creators.json')).json()
  assert.equal(script, browserSnapshot(snapshot.directory, snapshot.feeds))
  assert.deepEqual(snapshot.directory, directory)
  for (const { author } of directory) {
    const id = 'creator_' + author.handle
    assert.equal(snapshot.feeds[id], await (await get('/feed/' + id + '.xml')).text())
  }
})
