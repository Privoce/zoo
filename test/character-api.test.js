import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer, request } from 'node:http'
import { test } from 'node:test'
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

test('the start link guides AI apps to launch a personal local Zoo and still plays in a browser', async (t) => {
  const { get } = await serve(t, undefined, false)
  function checkLaunch(guide) {
    for (const step of [
      'node --version',
      'Node.js 24',
      'https://zoo.voce.chat/capi/capi.zip',
      '~/Zoo/Zoo.html',
      'AGENTS.md',
      'node edit.mjs show',
      'node launch.mjs',
      'node run.mjs --offline',
      '127.0.0.1',
      'https://zoo.voce.chat/Zoo.html',
    ])
      assert.ok(guide.includes(step), step)
    assert.ok(guide.indexOf('node --version') < guide.indexOf('https://zoo.voce.chat/capi/capi.zip'))
    assert.match(guide, /Never install or upgrade anything|不要安装或升级任何软件/)
    assert.match(guide, /go straight to step 3|立即转到第 3 步/)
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
    assert.ok(guide.indexOf('ChatGPT') >= 0 && guide.indexOf('ChatGPT') < guide.indexOf('node --version'))
    assert.ok(guide.includes(zh ? '预览' : 'Preview'))
    assert.ok(guide.includes(zh ? '先询问用户' : 'Ask before'))
    const preview = guide.match(/```html\n([\s\S]*?)\n```/)?.[1]
    assert.ok(preview?.includes('https://zoo.voce.chat/chat.js'))
    assert.doesNotMatch(preview, /<(?:a\s|iframe)|window\.open|location\./i)
    const direct = await get(zh ? '/start.zh.md' : '/start.en.md')
    assert.match(direct.headers.get('content-type'), /text\/markdown/)
    assert.equal(await direct.text(), guide)
    assert.ok(guide.includes(zh ? '沿用同一个标签页' : 'Reuse that tab for edits'))
    assert.ok(guide.includes(zh ? '本机链接或 Zoo.html 文件' : 'local link or the Zoo.html file'))
    assert.ok(guide.includes(zh ? '不要启动外部浏览器' : 'Don’t launch an external browser'))
    assert.ok(guide.includes(zh ? '远程沙盒' : 'remote sandbox'))
    assert.ok(guide.includes(zh ? '恢复草稿' : 'restores the draft'))
    assert.doesNotMatch(guide, /greeting|session\.mjs|hook|publish|submit|问好|投稿|发布/i)
  }
  const page = await get('/start', { headers: { accept: 'text/html,*/*' } })
  const html = await page.text()
  assert.match(html, /id="start-guide"/)
  assert.match(html, /src="\/app.js"/)
  checkLaunch(html)
  assert.match(html, /built-in browser or preview/)
  assert.match(html, /不要启动外部浏览器/)
  const module = await get('/chat.js', { headers: { origin: 'null' } })
  assert.equal(module.status, 200)
  assert.match(module.headers.get('content-type'), /javascript/)
  assert.equal(module.headers.get('access-control-allow-origin'), '*')
  assert.equal(module.headers.get('set-cookie'), null)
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
