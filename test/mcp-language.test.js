import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { guestCard } from '../src/guest.js'
import { createZoo } from '../src/server.js'

const guides = {
  en: readFileSync(new URL('../public/zoo-prompt.en.md', import.meta.url), 'utf8'),
  zh: readFileSync(new URL('../public/zoo-prompt.md', import.meta.url), 'utf8'),
}
const english = { 'openai/locale': 'en-GB' }
const chinese = { 'openai/locale': 'zh-Hans-CN' }

async function serve(t, status) {
  const http = createServer().listen(0, '127.0.0.1')
  await once(http, 'listening')
  const base = 'http://127.0.0.1:' + http.address().port
  const inbox = { submit: t.mock.fn(), share: t.mock.fn(), status }
  const zoo = createZoo({ base, hosted: true, inbox })
  http.on('request', zoo.app)
  t.after(() => {
    http.close()
    zoo.close()
    assert.equal(inbox.submit.mock.callCount(), 0)
    assert.equal(inbox.share.mock.callCount(), 0)
  })
  return async (path, accept) => {
    const client = new Client({ name: 'bilingual-reader', version: '1' })
    t.after(() => client.close())
    const headers = accept ? { 'Accept-Language': accept } : {}
    await client.connect(new StreamableHTTPClientTransport(new URL(path, base), { requestInit: { headers } }))
    return client
  }
}

function localized(text, language) {
  assert.ok(text?.trim())
  if (language === 'zh') assert.match(text, /\p{Script=Han}/u)
  else {
    assert.match(text, /[a-z]{3}/i)
    assert.doesNotMatch(text, /\p{Script=Han}/u)
  }
}

test('Zoo and Capi select the guide per request without changing a connected client’s default', async (t) => {
  const connect = await serve(t)
  assert.equal((await connect('/mcp')).getInstructions(), guides.en)
  assert.equal((await connect('/mcp/capi', 'fr-CA, de;q=0.8')).getInstructions(), guides.en)
  for (const path of ['/mcp', '/mcp/capi']) {
    const client = await connect(path, 'fr, en-US;q=0.3, zh-TW;q=0.9')
    assert.equal(client.getInstructions(), guides.zh)
    for (const name of ['zoo', 'capi']) {
      const prompt = async (params) => (await client.getPrompt({ name, ...params })).messages[0].content.text
      assert.equal(await prompt({ _meta: english }), guides.en)
      assert.equal(await prompt({ _meta: chinese, arguments: { language: 'en' } }), guides.en)
      assert.equal(await prompt({ _meta: english, arguments: { language: 'zh' } }), guides.zh)
      assert.equal(await prompt({ arguments: {} }), guides.zh)
    }
    const name = 'capi_subscription'
    const tool = (await client.listTools()).tools.find((item) => item.name === name)
    assert.deepEqual(tool.inputSchema.properties, {})
    localized(tool.description, 'zh')
    for (const [_meta, lang] of [
      [english, 'en'],
      [undefined, 'zh'],
    ]) {
      const { structuredContent: manifest } = await client.callTool({ name, arguments: {}, _meta })
      assert.equal(manifest.instructions, guides[lang])
      localized(manifest.prompt.prompt, lang)
      assert.equal(manifest.id, 'creator_suhan1996')
      assert.equal(manifest.author.name, 'Han Su')
      assert.equal(manifest.animal.name, 'Capybara')
    }
  }
})

test('a named animal localizes its MCP instructions while its art and identity stay unchanged', async (t) => {
  const connect = await serve(t)
  const path = '/mcp/creator_zoo-yuzu'
  const en = await connect(path, 'en-US')
  const zh = await connect(path, 'zh-CN')
  localized(en.getInstructions(), 'en')
  localized(zh.getInstructions(), 'zh')
  const name = 'zoo_subscription'
  for (const [_meta, lang] of [
    [chinese, 'zh'],
    [undefined, 'en'],
  ]) {
    const [tool] = (await en.listTools({ _meta })).tools
    assert.equal(tool.name, name)
    assert.deepEqual(tool.inputSchema.properties, {})
    localized(tool.description, lang)
  }
  const { structuredContent: card } = await en.callTool({ name, arguments: {} })
  assert.equal(card.animal.id, 'creator_zoo-yuzu')
  assert.equal(card.animal.name, 'Yuzu')
  assert.deepEqual((await zh.callTool({ name, arguments: {} })).structuredContent, card)
})

test('preview language is independent of public names, guest IDs and post content', async (t) => {
  const connect = await serve(t)
  const client = await connect('/mcp', 'zh-CN')
  const drawing = { animal: { name: '栗子 Miu', species: 'fox', color: '#ac672e' }, author: { name: '林 River' } }
  const card = guestCard(drawing)
  const link = { title: '雨天 · Rain', url: 'https://example.org/rain.mp4' }
  for (const [language, _meta, expected] of [
    [undefined, english, 'en'],
    ['zh', english, 'zh'],
    ['en', chinese, 'en'],
    [undefined, undefined, 'zh'],
  ]) {
    const { tools } = await client.listTools({ _meta })
    const submissions = tools.filter((tool) =>
      ['submit_character', 'share_link', 'submission_status'].includes(tool.name),
    )
    assert.equal(submissions.length, 3)
    assert.doesNotMatch(JSON.stringify(submissions), /github|pull request|\bPR\b|reviewUrl/i)
    async function preview(name, input) {
      const result = await client.callTool({
        name,
        arguments: { ...input, language, confirmPublic: false },
        _meta,
      })
      assert.ok(!result.isError, result.content[0].text)
      const draft = result.structuredContent
      assert.doesNotMatch(JSON.stringify(result), /github|pull request|\bPR\b|reviewUrl|animals\//i)
      assert.equal(draft.state, 'preview')
      localized(draft.message, expected)
      return draft
    }
    const animal = await preview('submit_character', drawing)
    assert.equal(animal.handle, card.author.handle)
    assert.deepEqual(animal.card, card)
    const post = await preview('share_link', { ...link, handle: 'suhan1996' })
    assert.equal(post.animalName, 'Capybara')
    assert.deepEqual(post.post, { ...link, category: 'video' })
  }
})

test('status checks report verified states in the requested language without review links or guesses', async (t) => {
  let state
  const client = await (await serve(t, async () => state))('/mcp')
  const name = 'submission_status'
  const handle = 'zoo-1234567890abcdef'
  for (const [_meta, language] of [
    [english, 'en'],
    [chinese, 'zh'],
  ]) {
    const { tools } = await client.listTools({ _meta })
    localized(tools.find((tool) => tool.name === name).description, language)
    for (state of ['unknown', 'queued', 'received', 'in_review', 'approved', 'closed']) {
      const response = await client.callTool({ name, arguments: { handle, language } })
      assert.equal(response.structuredContent.state, state)
      localized(response.structuredContent.message, language)
      assert.doesNotMatch(
        JSON.stringify(response),
        /github|pull request|\bPR\b|reviewUrl|tomorrow|holiday|weekend|明天|周末|假期/i,
      )
    }
  }
})

test('invalid input gets a localized correction without echoing the submitted value', async (t) => {
  const client = await (await serve(t))('/mcp', 'zh-CN')
  for (const [name, input] of [
    ['show_zoo', { view: 'invalid' }],
    ['design_animal', { color: 'invalid' }],
    ['submit_character', { author: {}, confirmPublic: false }],
    ['share_link', { url: 'invalid', confirmPublic: false }],
    ['submission_status', { handle: 'invalid' }],
  ]) {
    for (const language of ['zh', 'en']) {
      const result = await client.callTool({ name, arguments: { ...input, language, privateDetail: 'secret' } })
      assert.equal(result.isError, true)
      localized(result.content[0].text, language)
      assert.doesNotMatch(result.content[0].text, /secret|privateDetail|MCP error/)
    }
  }
})
