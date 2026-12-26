import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import express from 'express'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { handleMcp } from '../src/mcp.js'
import { createZoo } from '../src/server.js'

async function serve(t, create) {
  const http = createServer().listen(0, '127.0.0.1')
  await once(http, 'listening')
  const base = 'http://127.0.0.1:' + http.address().port
  const service = create({ base, path: ':memory:' })
  http.on('request', service.app)
  const clients = []
  t.after(async () => {
    await Promise.all(clients.map((client) => client.close()))
    service.close?.()
    await new Promise((resolve) => http.close(resolve))
  })
  async function connect(token, id) {
    const client = new Client({ name: 'zoo-test', version: '1' })
    clients.push(client)
    const url = new URL('/mcp' + (id ? '/' + id : ''), base)
    const transport = new StreamableHTTPClientTransport(url, {
      requestInit: { headers: { Authorization: 'Bearer ' + token } },
    })
    await client.connect(transport)
    assert.equal(transport.sessionId, undefined)
    return client
  }
  return { base, connect }
}

const call = (client, name, args = {}) => client.callTool({ name, arguments: args })

test('MCP only exposes two strict write tools and filters responses and errors', async (t) => {
  const writes = []
  const pet = { id: 'a_test', species: 'cat', color: '#112233', name: '栗子', secret: 'private' }
  const api = {
    me: () => ({ pet, token: 'private', inbox: ['private'] }),
    updatePet: (patch) => {
      writes.push(patch)
      return { ...pet, ...patch }
    },
    publish: (post) => {
      if (post.eventId === 'bad') throw new Error('private')
      writes.push(post)
      return { url: post.url, token: 'private' }
    },
  }
  const { connect } = await serve(t, () => {
    const app = express()
    app.all('/mcp', express.json(), (req, res) => handleMcp(req, res, api))
    return { app }
  })
  const client = await connect('fixture')
  assert.equal(client.getServerVersion().name, 'zoo-a_test')
  assert.equal(client.getServerCapabilities().resources, undefined)
  assert.equal(client.getServerCapabilities().prompts, undefined)
  await assert.rejects(client.listPrompts())
  await assert.rejects(client.listResources())
  const { tools } = await client.listTools()
  assert.deepEqual(tools.map((tool) => tool.name).sort(), ['zoo_appearance', 'zoo_share'])
  for (const name of ['zoo_me', 'zoo_park', 'zoo_inbox', 'zoo_ability', 'zoo_talk']) {
    assert.equal((await call(client, name)).isError, true)
  }
  assert.ok(
    tools.every((tool) => tool.annotations.readOnlyHint === false && !tool.inputSchema.additionalProperties),
  )
  const url = 'https://example.org/picture.jpg'
  for (const args of [{}, { id: 'other', name: '改名' }, { species: 'invalid' }, { color: '#123' }]) {
    assert.equal((await call(client, 'zoo_appearance', args)).isError, true)
  }
  for (const args of [
    {},
    { url, target: 'other' },
    { url, chat: 'private' },
    { url, category: 'other' },
    { url: 'https://login:password@example.org/' },
    { url: 'file:///tmp' },
    { url, eventId: 'has spaces' },
  ])
    assert.equal((await call(client, 'zoo_share', args)).isError, true)
  const failed = await call(client, 'zoo_share', { url, eventId: 'bad' })
  assert.equal(failed.isError, true)
  assert.doesNotMatch(JSON.stringify(failed), /private|example\.org/)
  const appearance = await call(client, 'zoo_appearance', { name: '小雨' })
  assert.deepEqual(appearance.structuredContent, { name: '小雨', species: 'cat', color: '#112233' })
  const post = { url, title: '云', category: 'image', eventId: 'image-1' }
  const shared = await call(client, 'zoo_share', post)
  assert.deepEqual(shared.structuredContent, { published: true, duplicate: false })
  assert.doesNotMatch(JSON.stringify([appearance, shared]), /private|example\.org/)
  assert.deepEqual(writes, [{ name: '小雨' }, post])
})

test('Named and generic endpoints isolate animals, share public feeds and reject rotated keys', async (t) => {
  const { base, connect } = await serve(t, createZoo)
  async function post(path, token, body = {}) {
    const response = await fetch(base + path, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    })
    assert.ok(response.ok, path + ' returned HTTP ' + response.status)
    return response.json()
  }
  async function player(named) {
    const { id, token } = await post('/api/session')
    await post('/api/animal', token, { name: '风', species: 'cat', color: '#00aaff' })
    const auth = await post('/api/credential', token, { scope: 'mcp' })
    const client = await connect(auth.token, named ? id : undefined)
    assert.equal(client.getServerVersion().name, 'zoo-' + id)
    const feed = async () => (await fetch(base + '/feed/' + id + '.xml')).text()
    return { id, token, key: auth.token, client, feed }
  }
  const [a, b] = await Promise.all([player(true), player(false)])
  const headers = { Authorization: 'Bearer ' + a.key, 'Content-Type': 'application/json' }
  assert.equal((await fetch(base + '/api/me', { headers })).status, 401)
  assert.equal((await fetch(base + '/api/library', { headers })).status, 401)
  const wrong = await fetch(base + '/mcp/' + b.id, { method: 'POST', headers, body: '{}' })
  assert.ok([401, 403, 404].includes(wrong.status))
  const cross = await fetch(base + '/mcp', {
    method: 'POST',
    headers: { ...headers, Origin: 'https://other.invalid' },
    body: '{}',
  })
  assert.equal(cross.status, 403)
  assert.equal((await fetch(base + '/mcp', { headers })).status, 405)
  const look = { name: '白云', color: '#55AAFF', species: 'cat' }
  assert.deepEqual((await call(a.client, 'zoo_appearance', look)).structuredContent, look)
  const item = { title: '柏林', url: 'https://example.org/berlin', eventId: 'publish-1', category: 'web' }
  assert.equal((await call(a.client, 'zoo_share', item)).structuredContent.duplicate, false)
  assert.equal((await call(a.client, 'zoo_share', item)).structuredContent.duplicate, true)
  await post('/api/publish', b.token, {
    title: '东京',
    url: 'https://example.org/tokyo',
    eventId: 'publish-1',
  })
  const [first, second] = await Promise.all([a.feed(), b.feed()])
  assert.match(first, /example\.org\/berlin/)
  assert.doesNotMatch(first, /example\.org\/tokyo|zoo_mcp_/)
  assert.match(second, /example\.org\/tokyo/)
  assert.doesNotMatch(second, /example\.org\/berlin|zoo_mcp_/)
  await post('/api/credential', a.token, { scope: 'mcp' })
  await assert.rejects(call(a.client, 'zoo_appearance', look), /401|unauthorized|凭据/i)
})
