import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { createZoo } from '../src/server.js'
import { loadCreators } from '../src/creators.js'

async function serve(t, hosted = false) {
  const http = createServer().listen(0, '127.0.0.1')
  await once(http, 'listening')
  const base = 'http://127.0.0.1:' + http.address().port
  const zoo = createZoo({ base, hosted })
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

test('hosted MCP supports anonymous, stateless reads with no private or write endpoints', async (t) => {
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
    loadCreators().map(({ author, animal }) => ({ author, animal })),
  )
  const profile = await (await request('/profile.html')).text()
  assert.match(profile, /profile\.js/)
  for (const { author, animal } of directory) {
    const id = 'creator_' + author.handle
    assert.equal(await (await request('/@' + author.handle)).text(), profile)
    const path = '/mcp/' + id
    const manifest = await (await request(path)).json()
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
