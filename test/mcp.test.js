import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, get, request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { publicationPrompt } from '../public/design.js'
import { createInbox } from '../src/inbox.js'
import { postID } from '../src/posts.js'
import { createZoo } from '../src/server.js'
import { loadCreators } from '../src/creators.js'
import { loadCatalog } from '../src/catalog.js'
import { edition } from '../public/edition.js'

async function serve(t, hosted = false, creatorsDir, inbox) {
  const http = createServer().listen(0, '127.0.0.1')
  await once(http, 'listening')
  const base = 'http://127.0.0.1:' + http.address().port
  const zoo = createZoo({ base, hosted, creatorsDir, inbox })
  http.on('request', zoo.app)
  t.after(() => {
    http.close()
    zoo.close()
  })
  async function connect(path) {
    const client = new Client({ name: 'zoo-reader', version: '1' })
    const transport = new StreamableHTTPClientTransport(new URL(path, base))
    t.after(() => client.close())
    await client.connect(transport)
    assert.equal(transport.sessionId, undefined)
    return client
  }
  return { base, connect, request: (path, init) => fetch(base + path, init) }
}

test('without a configured inbox the library is anonymous and read-only', async (t) => {
  const { request, connect } = await serve(t, true)
  for (const path of ['/mcp', '/mcp/capi']) {
    const res = await request(path)
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('set-cookie'), null)
    assert.equal(res.headers.get('www-authenticate'), null)
    const client = await connect(path)
    const { tools } = await client.listTools()
    assert.deepEqual(
      tools.map((tool) => tool.name),
      path === '/mcp' ? ['capi_subscription', 'show_zoo', 'design_animal'] : ['capi_subscription'],
    )
    assert.equal(tools[0].annotations.readOnlyHint, true)
    const result = await client.callTool({ name: tools[0].name, arguments: {} })
    assert.deepEqual(result.structuredContent, await res.json())
  }
  for (const path of ['/mcp/creator_unknown', '/mcp/a_private', '/api/me', '/creators.json', '/']) {
    assert.equal((await request(path)).status, 404)
  }
  for (const path of ['/api/session', '/api/publish', '/webhook', '/register', '/token']) {
    assert.equal((await request(path, { method: 'POST' })).status, 404)
  }
})

// Connect only to loopback. node:http lets us set Host independently of
// the socket's address, including for cross-origin and proxy-header cases.
async function serveHosts(t, base, hosted = true) {
  const zoo = createZoo({ base, hosted })
  const http = createServer(zoo.app).listen(0, '127.0.0.1')
  await once(http, 'listening')
  t.after(() => http.close())
  return async (target, path, { origin = target, tool, forwarded } = {}) => {
    const headers = { host: new URL(target).host, origin }
    if (forwarded) headers['x-forwarded-host'] = new URL(forwarded).host
    if (tool) {
      headers.accept = 'application/json, text/event-stream'
      headers['content-type'] = 'application/json'
    }
    const req = httpRequest({
      hostname: '127.0.0.1',
      port: http.address().port,
      method: tool ? 'POST' : 'GET',
      path,
      headers,
    })
    const ready = once(req, 'response')
    req.end(
      tool &&
        JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: {} } }),
    )
    const [res] = await ready
    return new Response(res, { status: res.statusCode })
  }
}

test('both production MCP hosts keep their own links, resource URLs and strict origin checks', async (t) => {
  const production = ['https://zoo.voce.chat', 'https://zoo-mcp-library.vercel.app']
  for (const base of production) {
    const request = await serveHosts(t, base)
    for (const target of production) {
      const other = production.find((url) => url !== target)
      const manifest = await (await request(target, '/mcp', { forwarded: other })).json()
      assert.equal(manifest.library, target + '/mcp')
      assert.equal(manifest.mcp, target + '/mcp/capi')
      assert.equal(manifest.files['mine.js'], target + '/capi/mine.js')
      assert.deepEqual(await (await request(target, '/mcp/capi')).json(), manifest)
      const view = await (await request(target, '/mcp', { tool: 'show_zoo' })).json()
      assert.equal(view.result.structuredContent.url, target + '/viewer.html')
      const path = '/mcp/creator_zoo-yuzu'
      const card = await (await request(target, path)).json()
      assert.equal(card.subscribe, target + '/viewer.html#creator=zoo-yuzu')
      assert.equal(card.mcp, target + path)
      assert.equal(card.rss, target + '/feed/creator_zoo-yuzu.xml')
      const result = await (await request(target, path, { tool: 'zoo_subscription' })).json()
      assert.deepEqual(result.result.structuredContent, card)
      assert.equal((await request(target, '/mcp', { origin: other })).status, 403)
      assert.equal((await request(target, path, { origin: other, tool: 'zoo_subscription' })).status, 403)
      assert.equal((await request(target + '.example', '/mcp', { forwarded: target })).status, 403)
    }
  }
  const preview = await serveHosts(t, 'https://preview.example')
  for (const target of production) assert.equal((await preview(target, '/mcp')).status, 403)
  const dev = await serveHosts(t, production[0], false)
  assert.equal((await dev(production[1], '/mcp')).status, 403)
})

test('one shared URL opens Zoo in a browser while readers and MCP clients keep the manifest', async (t) => {
  const { request, base } = await serve(t, true)
  const accept = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
  for (const [path, viewer] of [
    ['/mcp', '/viewer.html'],
    ['/mcp/capi', '/viewer.html'],
    ['/mcp/creator_zoo-yuzu', '/viewer.html#creator=zoo-yuzu'],
  ]) {
    // Node fetch overwrites Sec-Fetch-Mode with cors.
    for (const headers of [
      { accept, 'sec-fetch-mode': 'navigate' },
      { accept, 'sec-fetch-mode': 'navigate', origin: 'https://chatgpt.com' },
      { accept: '*/*', 'sec-fetch-mode': 'navigate', origin: 'null' },
      { accept: '*/*', 'sec-fetch-dest': 'document' },
      { accept, origin: 'null' },
      { accept: 'text/html', origin: 'https://chatgpt.com' },
      { accept },
    ]) {
      const [nav] = await once(get(base + path + '?source=chat', { headers }), 'response')
      nav.resume()
      assert.equal(nav.statusCode, 302)
      assert.equal(nav.headers.location, viewer)
      assert.match(nav.headers.vary, /Sec-Fetch-Mode/i)
      assert.match(nav.headers.vary, /Sec-Fetch-Dest/i)
      assert.equal(nav.headers['cache-control'], 'no-store')
    }
    for (const headers of [{ accept }, { accept: 'application/json' }, { accept: '*/*' }]) {
      const response = await request(path, { headers })
      assert.equal(response.status, 200)
      assert.ok((await response.json()).animal)
    }
  }
})

test('public link redirects cannot bypass MCP origin checks or redirect to a supplied URL', async (t) => {
  const { base, request } = await serve(t, true)
  const origin = 'https://chatgpt.com'
  const navigation = { origin, accept: 'text/html', 'sec-fetch-mode': 'navigate' }
  for (const [path, headers, status] of [
    ['/mcp/unknown', navigation, 404],
    ['/mcp', { ...navigation, host: 'untrusted.example' }, 403],
    ['/mcp', { ...navigation, accept: 'application/json' }, 403],
    ['/mcp/capi', { ...navigation, accept: 'text/event-stream' }, 403],
    ['/mcp/creator_zoo-yuzu', { ...navigation, 'sec-fetch-mode': 'cors' }, 403],
  ]) {
    const [response] = await once(get(base + path, { headers }), 'response')
    response.resume()
    assert.equal(response.statusCode, status)
    assert.equal(response.headers.location, undefined)
  }
  const post = await request('/mcp', {
    method: 'POST',
    headers: { ...navigation, 'content-type': 'application/json' },
    body: '{}',
    redirect: 'manual',
  })
  assert.equal(post.status, 403)
})

test('show_zoo opens the requested canvas in chat and links to the same view in a browser', async (t) => {
  const { connect, base } = await serve(t)
  const client = await connect('/mcp')
  const name = 'show_zoo'
  const tool = (await client.listTools()).tools.find((item) => item.name === name)
  assert.equal(tool.annotations.readOnlyHint, true)
  assert.deepEqual(tool._meta.securitySchemes, [{ type: 'noauth' }])
  const uri = tool._meta.ui.resourceUri
  assert.match(uri, /^ui:\/\/zoo\/field-v\d+\.html$/)
  assert.equal(tool._meta['openai/outputTemplate'], uri)
  const resource = (await client.listResources()).resources.find((r) => r.uri === uri)
  assert.equal(resource.mimeType, 'text/html;profile=mcp-app')
  const [widget] = (await client.readResource({ uri })).contents
  assert.equal(widget.mimeType, resource.mimeType)
  assert.deepEqual(widget._meta.ui, resource._meta.ui)
  assert.equal(widget._meta.ui.domain, base)
  assert.deepEqual(widget._meta.ui.csp, { connectDomains: [base], resourceDomains: [base] })
  assert.doesNotMatch(widget.text, /<iframe/i)
  assert.deepEqual(
    [...widget.text.matchAll(/<script[^>]*src="([^"]+)"/g)].map((match) => match[1]),
    [base + '/p5.min.js', base + '/chatgpt.js'],
  )
  for (const view of [undefined, 'zoo', 'library', 'gallery']) {
    const url = base + '/viewer.html' + (view && view !== 'zoo' ? '?' + view : '')
    const result = await client.callTool({ name, arguments: view ? { view } : {} })
    assert.deepEqual(result.structuredContent, { view: view ?? 'zoo', url })
    assert.ok(result.content[0].text.includes(url))
  }
  for (const args of [{ view: 'https://other.example' }, { adopted: ['Yuzu'] }]) {
    assert.equal((await client.callTool({ name, arguments: args })).isError, true)
  }
  const capi = await connect('/mcp/capi')
  await assert.rejects(capi.readResource({ uri }))
})

test('design_animal returns only the requested edits and a browser preview without publishing', async (t) => {
  const submitted = []
  const { connect, request, base } = await serve(t, true, undefined, {
    submit: async (card) => submitted.push(card),
  })
  const before = await (await request('/mcp')).json()
  const client = await connect('/mcp')
  const name = 'design_animal'
  const { tools } = await client.listTools()
  const tool = tools.find((t) => t.name === name)
  const viewer = tools.find((t) => t.name === 'show_zoo')
  assert.deepEqual(tool.annotations, {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  })
  assert.equal(tool.inputSchema.additionalProperties, false)
  assert.deepEqual(Object.keys(tool.inputSchema.properties).sort(), [
    'color',
    'language',
    'name',
    'sketch',
    'species',
  ])
  assert.deepEqual(tool._meta.securitySchemes, [{ type: 'noauth' }])
  assert.equal(tool._meta.ui.resourceUri, viewer._meta.ui.resourceUri)
  assert.equal(tool._meta['openai/outputTemplate'], tool._meta.ui.resourceUri)
  const call = (args) => client.callTool({ name, arguments: args })
  const sketch = `function drawAnimal(p,z) {
    p.fill(z.color)
    p.ellipse(0,0,72,60 + p.sin(z.t))
    p.fill('#111111')
    p.circle(-14 + z.gazeX,0,6)
    p.circle(14 + z.gazeX,0,6)
  }`
  for (const args of [
    { name: '小 石头', species: 'fox', color: 'FfaAbB' },
    { sketch },
    { name: 'Pip' },
    { color: '#AACCEE' },
    { species: 'panda' },
  ]) {
    const result = await call(args)
    assert.ok(!result.isError, result.content[0].text)
    const { view, design, url } = result.structuredContent
    assert.equal(view, 'design')
    assert.deepEqual(design, { ...args, ...(args.color && { color: '#' + args.color.slice(-6).toLowerCase() }) })
    const preview = new URL(url)
    assert.equal(preview.origin, base)
    assert.equal(preview.pathname, '/viewer.html')
    assert.equal(preview.search, '')
    assert.doesNotMatch(url, /[\s()<>\[\]]/)
    const params = new URLSearchParams(preview.hash.slice(1))
    assert.equal(params.get('design'), '1')
    for (const [key, value] of Object.entries(design)) {
      assert.equal(params.get(key), key === 'color' ? value.slice(1) : value)
    }
    assert.ok(result.content[0].text.includes('](' + url + ')'))
    assert.match(result.content[0].text, /Save/)
  }
  for (const args of [
    {},
    { name: '' },
    { name: 'Capybara' },
    { name: 'HAn_su' },
    { name: 'Ｃａｐｉ' },
    { name: '<script>' },
    { name: 'a'.repeat(13) },
    { color: '#deadbeef' },
    { species: 'unknown' },
    { name: 'Pip', target: 'creator_suhan1996' },
    { name: 'Pip', confirmPublic: true },
    { name: 'Pip', sketch: 'function drawAnimal(p,z) { window.alert("private details") }' },
    { sketch: 'x'.repeat(8193) },
    { sketch: 'function drawAnimal(p,z) { /*' + '星'.repeat(2800) + '*/ p.circle(0,0,10) }' },
  ]) {
    const result = await call(args)
    assert.equal(result.isError, true)
    assert.equal(result.structuredContent, undefined)
    assert.doesNotMatch(JSON.stringify(result.content), /private details|viewer\.html/)
  }
  assert.deepEqual(submitted, [])
  assert.deepEqual(await (await request('/mcp')).json(), before)
})

test('each reviewed creator has the same public data in the UI, static files and named MCP', async (t) => {
  const { request, connect, base } = await serve(t)
  assert.deepEqual(await (await request('/health')).json(), { service: 'zoo', ok: true })
  const directory = await (await request('/creators.json')).json()
  assert.deepEqual(
    directory,
    loadCatalog().map(({ author, animal }) => ({ author, animal })),
  )
  const profile = await (await request('/profile.html')).text()
  assert.match(profile, /profile\.js/)
  for (const { author, animal } of directory) {
    const id = 'creator_' + author.handle
    assert.equal(await (await request('/@' + author.handle)).text(), profile)
    const path = '/mcp/' + id
    const manifest = await (await request(path)).json()
    assert.equal(manifest.subscribe, base + '/viewer.html#creator=' + author.handle)
    assert.deepEqual(manifest.animal, { id, ...animal })
    const client = await connect(path)
    assert.deepEqual(
      (await client.listTools()).tools.map((tool) => tool.name),
      ['zoo_subscription'],
    )
    const result = await client.callTool({ name: 'zoo_subscription', arguments: {} })
    assert.deepEqual(result.structuredContent, manifest)
    const { resources } = await client.listResources()
    assert.deepEqual(
      resources.map((r) => r.uri).sort(),
      ['js', 'json', 'xml'].map((ext) => base + '/feed/' + id + '.' + ext),
    )
    for (const { uri } of resources) {
      const file = await fetch(uri)
      assert.equal(file.status, 200)
      assert.equal((await client.readResource({ uri })).contents[0].text, await file.text())
    }
  }
})

test('artist sketches round-trip through the directory, named MCP and standalone p5 file', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'zoo-gallery-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const founder = loadCreators().find((record) => record.author.handle === 'suhan1996')
  const sketch = 'function drawAnimal(p, z) { p.fill(z.color); p.circle(0, 0, 60) }'
  const animal = { name: 'Kite', species: 'fox', color: '#1535ce', sketch }
  const author = { handle: 'blue', name: 'Blue', bio: '', links: [] }
  writeFileSync(join(dir, 'suhan1996.json'), JSON.stringify(founder))
  writeFileSync(join(dir, 'blue.json'), JSON.stringify({ author, animal }))
  const { request, connect } = await serve(t, false, dir)
  const parser = await request('/acorn.js')
  assert.equal(parser.status, 200)
  assert.match(parser.headers.get('content-type'), /javascript/)
  assert.doesNotMatch(await parser.text(), /from ['"]acorn['"]/)
  const directory = await (await request('/creators.json')).json()
  assert.deepEqual(
    directory.find((entry) => entry.author.handle === 'blue'),
    { author, animal },
  )
  const manifest = await (await request('/mcp/creator_blue')).json()
  assert.deepEqual(manifest.animal, { id: 'creator_blue', ...animal })
  const client = await connect('/mcp/creator_blue')
  const result = await client.callTool({ name: 'zoo_subscription', arguments: {} })
  assert.deepEqual(result.structuredContent, manifest)
  const resource = async (uri) => {
    const { contents } = await client.readResource({ uri })
    assert.equal(contents[0].text, await (await fetch(uri)).text())
    return contents[0].text
  }
  assert.equal(JSON.parse(await resource(manifest.json)).author.sketch, sketch)
  assert.ok((await resource(manifest.rss)).includes('<zoo:sketch>' + sketch + '</zoo:sketch>'))
  const script = await resource(manifest.sketch)
  assert.equal(script, edition([animal]))
  assert.match(script, /^\/\/ ZOO\/2 /)
  assert.ok(script.includes(sketch))
  assert.equal((await (await request('/mcp')).json()).animal.sketch, undefined)
})

test('MCP rejects cross-origin requests, legacy transports and invalid bodies', async (t) => {
  const { request } = await serve(t, true)
  for (const path of ['/mcp', '/mcp/capi', '/mcp/creator_suhan1996']) {
    assert.equal((await request(path, { headers: { origin: 'https://unrelated.example' } })).status, 403)
    assert.equal((await request(path, { headers: { accept: 'text/event-stream' } })).status, 405)
    assert.equal((await request(path, { method: 'DELETE' })).status, 405)
  }
  const post = (body) =>
    request('/mcp', { method: 'POST', body, headers: { 'Content-Type': 'application/json' } })
  assert.equal((await post('{')).status, 400)
  assert.equal((await post(JSON.stringify({ input: 'x'.repeat(25000) }))).status, 413)
  assert.equal((await request('/mcp', { method: 'POST', body: '{}' })).status, 415)
})

test('only the library can preview and queue a new public guest card, with explicit consent', async (t) => {
  const submitted = []
  const inbox = {
    async submit(card) {
      submitted.push(card)
      return { state: 'queued', handle: card.author.handle, reviewUrl: 'https://github.com/Privoce/zoo/pulls' }
    },
  }
  const { connect, request } = await serve(t, true, undefined, inbox)
  for (const path of ['/mcp/capi', '/mcp/creator_suhan1996']) {
    const readOnly = await connect(path)
    assert.equal(
      (await readOnly.listTools()).tools.some((tool) =>
        ['submit_character', 'share_link', 'submission_status'].includes(tool.name),
      ),
      false,
    )
  }
  const client = await connect('/mcp')
  const tools = (await client.listTools()).tools
  assert.deepEqual(
    tools.map((t) => t.name),
    ['capi_subscription', 'submit_character', 'share_link', 'submission_status', 'show_zoo', 'design_animal'],
  )
  assert.equal(tools[1].annotations.readOnlyHint, false)
  assert.equal(tools[1].annotations.idempotentHint, true)
  assert.equal(tools[1].inputSchema.additionalProperties, false)
  const byline = tools[1].inputSchema.properties.author
  assert.deepEqual(Object.keys(byline.properties), ['name'])
  assert.deepEqual(byline.required, ['name'])
  assert.equal(byline.additionalProperties, false)
  const animal = {
    name: 'Sky',
    species: 'cat',
    color: '#3344ee',
    sketch: 'function drawAnimal(p,z) {p.circle(0, 0, 50)}',
  }
  const card = { animal, author: { name: 'River' } }
  const call = (args) => client.callTool({ name: 'submit_character', arguments: args })
  const preview = (await call({ ...card, confirmPublic: false })).structuredContent
  assert.equal(preview.state, 'preview')
  assert.equal(preview.card.animal.sketch, animal.sketch)
  assert.equal(preview.handle, preview.card.author.handle)
  assert.equal(preview.path, undefined)
  assert.match(preview.message, /public even if/)
  for (const args of [
    card,
    { ...card, confirmPublic: 'true' },
    { ...card, confirmPublic: true, author: { name: 'River', handle: 'suhan1996' } },
    { ...card, confirmPublic: true, author: { name: 'River', bio: 'private' } },
    { ...card, confirmPublic: true, author: { name: 'River', links: [] } },
    { ...card, confirmPublic: true, author: { name: ' ' } },
    { ...card, confirmPublic: true, animal: { ...animal, name: 'Capybara' } },
    { ...card, confirmPublic: true, animal: { ...animal, sketch: 'window.alert()' } },
    { ...card, confirmPublic: true, posts: [] },
    { ...card, confirmPublic: true, ability: { prompt: 'hidden' } },
  ])
    assert.equal((await call(args)).isError, true)
  assert.deepEqual(submitted, [])
  const receipt = (await call({ ...card, confirmPublic: true })).structuredContent
  assert.equal(receipt.state, 'queued')
  assert.equal(receipt.handle, preview.handle)
  assert.deepEqual(Object.keys(receipt).sort(), ['handle', 'message', 'state'])
  assert.match(receipt.message, /Zoo received your animal/)
  assert.deepEqual(submitted, [preview.card])
  assert.equal((await request('/mcp/creator_' + receipt.handle)).status, 404)
  assert.equal((await request('/api/review', { method: 'POST' })).status, 404)
  inbox.submit = async () => {
    throw Error('private details')
  }
  const err = await call({ ...card, confirmPublic: true })
  assert.equal(err.isError, true)
  assert.doesNotMatch(JSON.stringify(err), /private details/)
})

test('checking a submission accepts only the original handle and keeps storage errors private', async (t) => {
  const inbox = {
    status: t.mock.fn(async () => {
      throw Error('private details')
    }),
  }
  const client = await (await serve(t, true, undefined, inbox)).connect('/mcp')
  const name = 'submission_status'
  const tool = (await client.listTools()).tools.find((tool) => tool.name === name)
  assert.equal(tool.annotations.readOnlyHint, true)
  assert.equal(tool.annotations.idempotentHint, true)
  assert.equal(tool.annotations.destructiveHint, false)
  assert.deepEqual(tool.inputSchema.required, ['handle'])
  assert.deepEqual(Object.keys(tool.inputSchema.properties).sort(), ['handle', 'language'])
  assert.equal(tool.inputSchema.additionalProperties, false)
  const handle = 'zoo-1234567890abcdef'
  const feedKey = 'zoo_feed_' + 'a'.repeat(43)
  const call = (args) => client.callTool({ name, arguments: args })
  for (const args of [
    { handle: 'Bean' },
    { handle: 'link-1234567890abcdef' },
    { handle: feedKey },
    { handle, feedKey },
    { handle, confirmPublic: true },
  ]) {
    const response = await call(args)
    assert.equal(response.isError, true)
    assert.ok(!JSON.stringify(response).includes(feedKey))
  }
  assert.equal(inbox.status.mock.callCount(), 0)
  const error = await call({ handle })
  assert.equal(inbox.status.mock.callCount(), 1)
  assert.equal(error.isError, true)
  assert.doesNotMatch(JSON.stringify(error), /private details/)
})

test('chat publication and sharing keep drafts private and expose only reviewed links in the owner feed', async (t) => {
  let record = null
  const inbox = createInbox({
    async read() {
      return structuredClone(record)
    },
    async save(state) {
      record = { state: structuredClone(state) }
      return true
    },
  })
  const dir = mkdtempSync(join(tmpdir(), 'zoo-chat-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const founder = loadCreators().find((c) => c.author.handle === 'suhan1996')
  writeFileSync(join(dir, 'suhan1996.json'), JSON.stringify(founder))
  const initial = await serve(t, false, dir, inbox)
  const client = await initial.connect('/mcp')
  const prompt = publicationPrompt('publish', {
    name: 'Nova',
    color: '#5588dd',
    species: 'fox',
    id: 'mine',
    sketch: 'function drawAnimal(p,z) {p.circle(0, 0, 50)}',
  })
  const animal = JSON.parse(prompt.split('\n').at(-1))
  const submit = async (confirmPublic, language = 'en', agent = client) => {
    const response = await agent.callTool({
      name: 'submit_character',
      arguments: { animal, author: { name: 'River' }, confirmPublic, language },
    })
    assert.doesNotMatch(JSON.stringify(response), /github|pull request|\bPR\b|reviewUrl|animals\//i)
    return response
  }
  const card = (await submit(false)).structuredContent.card
  assert.deepEqual(card.animal, animal)
  assert.equal(record, null)
  async function checkStatus(agent, state, profileUrl) {
    const snapshot = structuredClone(record)
    const handle = card.author.handle
    const response = await agent.callTool({ name: 'submission_status', arguments: { handle } })
    assert.deepEqual(record, snapshot)
    assert.doesNotMatch(
      JSON.stringify(response),
      /github|pull request|\bPR\b|reviewUrl|zoo_feed_|drawAnimal|River|tomorrow|weekend|holiday/i,
    )
    const status = response.structuredContent
    assert.ok(status.message)
    assert.deepEqual(status, {
      state,
      handle,
      message: status.message,
      ...(profileUrl && { profileUrl }),
    })
  }
  await checkStatus(client, 'unknown')
  const { handle, feedKey, message } = (await submit(true)).structuredContent
  await checkStatus(client, 'queued')
  assert.ok(feedKey)
  assert.match(message, /this chat/)
  assert.doesNotMatch(message, /feedKey|zoo_feed_/)
  assert.equal((await submit(true)).structuredContent.feedKey, undefined)
  assert.deepEqual(await inbox.next(), card)
  const fields = { url: 'https://example.org/film.mp4', title: 'A short film' }
  const share = async (agent, data) => {
    const response = await agent.callTool({ name: 'share_link', arguments: data })
    assert.doesNotMatch(JSON.stringify(response), /github|pull request|\bPR\b|reviewUrl|animals\//i)
    return response
  }
  const draft = { ...fields, confirmPublic: false }
  const send = { ...fields, handle, feedKey, confirmPublic: true }
  const firstPreview = (await share(client, draft)).structuredContent
  assert.deepEqual(firstPreview.post, { ...fields, category: 'video' })
  assert.equal((await share(client, send)).isError, true, 'A pending animal has no public feed')
  assert.equal(await inbox.ack(handle, 4), true)
  await checkStatus(client, 'received')
  const duplicate = (await submit(true, 'zh')).structuredContent
  assert.equal(duplicate.state, 'review')
  assert.match(duplicate.message, /无需重复投稿/)
  assert.equal(duplicate.feedKey, undefined)
  assert.equal(await inbox.next(), null)
  // Simulate the human review and deployment, using only disposable files.
  writeFileSync(join(dir, handle + '.json'), JSON.stringify(card))
  const published = await serve(t, false, dir, inbox)
  const agent = await published.connect('/mcp')
  await checkStatus(agent, 'published', published.base + '/@' + handle)
  const liveAnimal = (await submit(true, 'en', agent)).structuredContent
  assert.equal(liveAnimal.state, 'published')
  assert.ok(liveAnimal.profileUrl.endsWith('/@' + handle))
  const before = JSON.stringify(record)
  const targetPreview = (await share(agent, { ...draft, handle })).structuredContent
  assert.equal(targetPreview.animalName, 'Nova')
  assert.deepEqual(targetPreview.post, firstPreview.post)
  assert.ok(!JSON.stringify(targetPreview).includes(feedKey))
  const ownerPreview = (await share(agent, { ...draft, handle: 'suhan1996' })).structuredContent
  assert.match(ownerPreview.message, /Preview only.*Nothing was submitted/)
  for (const patch of [
    { handle: undefined },
    { feedKey: undefined },
    { handle: 'suhan1996' },
    { handle: 'zoo-milo' },
    { feedKey: 'zoo_feed_' + 'x'.repeat(43) },
    { confirmPublic: undefined },
    { animal },
    { author: 'River' },
    { url: 'https://example.org/?token=private' },
    { url: 'http://127.0.0.1/' },
    { title: feedKey },
    { url: 'https://example.org/' + feedKey },
  ]) {
    const response = await share(agent, { ...send, ...patch })
    assert.equal(response.isError, true)
    assert.ok(!JSON.stringify(response).includes(feedKey))
  }
  assert.equal(JSON.stringify(record), before)
  const queued = (await share(agent, send)).structuredContent
  assert.equal(queued.state, 'queued')
  assert.equal(queued.handle, handle)
  assert.match(queued.message, /Zoo received your link/)
  assert.ok(!JSON.stringify(queued).includes(feedKey))
  assert.deepEqual((await share(agent, send)).structuredContent, queued)
  const pending = await inbox.next()
  assert.equal(pending.handle, handle)
  assert.equal(pending.post.category, 'video')
  assert.ok(!JSON.stringify(record).includes(feedKey))
  const path = '/feed/creator_' + handle + '.xml'
  assert.ok(!(await (await published.request(path)).text()).includes(fields.url))
  mkdirSync(join(dir, 'posts'))
  writeFileSync(join(dir, 'posts', postID(pending) + '.json'), JSON.stringify(pending))
  assert.equal(await inbox.ack(postID(pending), 5), true)
  const linkRetry = (await share(agent, { ...send, language: 'zh' })).structuredContent
  assert.equal(linkRetry.state, 'review')
  assert.equal(linkRetry.handle, handle)
  assert.match(linkRetry.message, /无需重复提交/)
  assert.equal(await inbox.next(), null)
  const live = await serve(t, false, dir, inbox)
  const rss = await (await live.request(path)).text()
  assert.ok(rss.includes(fields.url))
  assert.ok(rss.includes(animal.sketch))
  assert.ok(!rss.includes(feedKey))
  for (const file of ['/feed/creator_suhan1996.xml', '/creators.json', '/feed/library.xml']) {
    const xml = await (await live.request(file)).text()
    assert.ok(!xml.includes(fields.url))
  }
})
