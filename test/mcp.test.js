import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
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
      ['capi_subscription'],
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
      (await readOnly.listTools()).tools.some((tool) => tool.name === 'submit_character'),
      false,
    )
  }
  const client = await connect('/mcp')
  const tools = (await client.listTools()).tools
  assert.deepEqual(
    tools.map((t) => t.name),
    ['capi_subscription', 'submit_character'],
  )
  assert.equal(tools[1].annotations.readOnlyHint, false)
  assert.equal(tools[1].annotations.idempotentHint, true)
  assert.equal(tools[1].inputSchema.additionalProperties, false)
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
  assert.match(preview.path, /^animals\/zoo-[a-f0-9]{16}\.json$/)
  for (const args of [
    card,
    { ...card, confirmPublic: 'true' },
    { ...card, confirmPublic: true, author: { name: 'River', handle: 'suhan1996' } },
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
