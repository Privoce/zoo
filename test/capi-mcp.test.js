import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { handleCapiMcp } from '../src/mcp.js'

async function fixture(t) {
  const app = express()
  const http = app.listen(0, '127.0.0.1')
  await once(http, 'listening')
  const base = 'http://127.0.0.1:' + http.address().port
  const url = new URL('/mcp/capi', base)
  const files = [
    {
      name: 'Capi.js',
      uri: base + '/Capi.js',
      mimeType: 'text/javascript',
      text: 'throw Error("data only")',
    },
    {
      name: 'Capi.md',
      uri: 'https://example.invalid/Capi.md',
      mimeType: 'text/markdown',
      text: '# Capi 水豚',
    },
  ]
  const manifest = { name: 'Capi', author: 'Han Su', files: files.map(({ uri }) => uri) }
  const pack = { files, manifest, instructions: '只读订阅 Han Su 的 Capi。' }
  let downloads = 0
  app.get('/Capi.js', (req, res) => {
    downloads++
    res.sendStatus(404)
  })
  app.all('/mcp/capi', express.json(), (req, res) => handleCapiMcp(req, res, pack))
  const client = new Client({ name: 'capi-test', version: '1' })
  t.after(async () => {
    await client.close()
    await new Promise((resolve) => http.close(resolve))
  })
  const transport = new StreamableHTTPClientTransport(url)
  await client.connect(transport)
  assert.equal(transport.sessionId, undefined)
  return { client, pack, url, downloads: () => downloads }
}

test('Capi serves the supplied public instructions, prompt and exact files without downloading them', async (t) => {
  const { client, pack, downloads, url } = await fixture(t)
  assert.equal(client.getServerVersion().name, 'capi')
  assert.equal(client.getInstructions(), pack.instructions)
  const { prompts } = await client.listPrompts()
  assert.deepEqual(
    prompts.map((p) => p.name),
    ['zoo', 'capi'],
  )
  assert.deepEqual((await client.getPrompt({ name: 'capi' })).messages, [
    { role: 'user', content: { type: 'text', text: pack.instructions } },
  ])
  const { resources } = await client.listResources()
  assert.deepEqual(
    resources,
    pack.files.map(({ name, uri, mimeType }) => ({ name, uri, mimeType })),
  )
  for (const { uri, mimeType, text } of pack.files) {
    const { contents } = await client.readResource({ uri })
    assert.deepEqual(contents, [{ uri, mimeType, text }])
  }
  await assert.rejects(client.readResource({ uri: url.origin + '/private' }))
  await assert.rejects(client.getPrompt({ name: 'unregistered' }))
  assert.equal(downloads(), 0)
})

test('The sole public tool takes no parameters and returns the same manifest in both formats', async (t) => {
  const { client, pack } = await fixture(t)
  const { tools } = await client.listTools()
  assert.deepEqual(
    tools.map((tool) => tool.name),
    ['capi_subscription'],
  )
  const [tool] = tools
  assert.deepEqual(tool.annotations, {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  })
  assert.deepEqual(tool.inputSchema.properties, {})
  assert.equal(tool.inputSchema.additionalProperties, false)
  for (const input of [{ name: tool.name }, { name: tool.name, arguments: {} }]) {
    const result = await client.callTool(input)
    assert.deepEqual(result.structuredContent, pack.manifest)
    assert.deepEqual(result.content, [{ type: 'text', text: JSON.stringify(pack.manifest) }])
  }
  for (const name of [tool.name, 'zoo_appearance', 'zoo_share']) {
    const result = await client.callTool({ name, arguments: { name: 'other' } })
    assert.equal(result.isError, true)
    assert.equal(result.structuredContent, undefined)
  }
})

test('The public endpoint retains the POST and origin restrictions', async (t) => {
  const { url } = await fixture(t)
  const get = await fetch(url)
  assert.equal(get.status, 405)
  assert.equal(get.headers.get('allow'), 'POST')
  const request = (origin) =>
    fetch(url, {
      method: 'POST',
      headers: {
        Origin: origin,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    })
  assert.equal((await request('https://other.invalid')).status, 403)
  assert.equal((await request(url.origin)).status, 200)
})
