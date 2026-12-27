import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { registerZooViewer } from '../src/chatgpt.js'

const origin = 'https://preview.example'
async function viewer(t, locale) {
  const server = new McpServer({ name: 'zoo', version: '1' })
  registerZooViewer(server, origin, locale)
  const client = new Client({ name: 'viewer-test', version: '1' })
  const [a, b] = InMemoryTransport.createLinkedPair()
  t.after(() => client.close())
  await server.connect(a)
  await client.connect(b)
  return client
}

test('viewer tool titles, schema help, invocation status and fallback follow the request locale', async (t) => {
  const client = await viewer(t, 'zh')
  const { tools } = await client.listTools()
  for (const tool of tools) {
    for (const text of [
      tool.title,
      tool.description,
      tool._meta['openai/toolInvocation/invoking'],
      tool._meta['openai/toolInvocation/invoked'],
      ...Object.values(tool.inputSchema.properties).map((field) => field.description),
    ])
      assert.match(text, /\p{Script=Han}/u)
  }
  const [page] = (await client.readResource({ uri: tools[0]._meta.ui.resourceUri })).contents
  assert.match(page.text, /<html lang="zh">/)
  assert.match(page.text, /打开 Zoo/)
  assert.equal(page._meta.ui.domain, origin)
  const result = await client.callTool({ name: 'show_zoo', arguments: { view: 'library' } })
  assert.match(result.content[0].text, /在浏览器中打开 Zoo/)
  assert.deepEqual(result.structuredContent, { view: 'library', url: origin + '/viewer.html?library' })
})

test('viewer replies honor explicit language then metadata without changing the drawing, URL or next call', async (t) => {
  const client = await viewer(t)
  const call = (name, args, locale) =>
    client.callTool({ name, arguments: args, _meta: { 'openai/locale': locale } })
  const draft = { name: '小 Pip', species: 'fox', color: '#c97ab0' }
  const zh = await call('design_animal', draft, 'zh-Hans-CN')
  const en = await call('design_animal', { ...draft, language: 'en' }, 'zh-TW')
  assert.match(zh.content[0].text, /保存/)
  assert.match(en.content[0].text, /Save/)
  assert.deepEqual(zh.structuredContent, en.structuredContent)
  assert.deepEqual(en.structuredContent.design, draft)
  const url = new URL(en.structuredContent.url)
  assert.equal(url.origin, origin)
  assert.ok(!url.href.includes('language'))
  const invalid = await call('design_animal', { name: 'Capybara', language: 'zh' }, 'en-US')
  assert.equal(invalid.isError, true)
  assert.match(invalid.content[0].text, /名字/)
  assert.match((await call('show_zoo', { language: 'zh' }, 'en-US')).content[0].text, /打开 Zoo/)
  assert.match((await client.callTool({ name: 'show_zoo', arguments: {} })).content[0].text, /Open Zoo/)
})
