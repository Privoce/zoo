import { spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { createZoo } from '../src/server.js'
import { capiPack } from '../src/capi.js'

test('one public URL yields the same local files over HTTP, MCP and the offline download', async (t) => {
  const http = createServer().listen(0, '127.0.0.1')
  await once(http, 'listening')
  const base = 'http://127.0.0.1:' + http.address().port
  const zoo = createZoo({ base })
  http.on('request', zoo.app)
  const client = new Client({ name: 'reader', version: '1' })
  t.after(async () => {
    await client.close()
    http.close()
    zoo.close()
  })
  const url = base + '/mcp/capi'
  const manifest = await (await fetch(url)).json()
  assert.equal(manifest.mcp, url)
  assert.equal(manifest.personal.library, base + '/viewer.html?library')
  assert.equal(manifest.personal.viewer, base + '/viewer.html')
  assert.equal(manifest.personal.chatgptSetup, base + '/viewer.html?chatgpt')
  assert.equal(manifest.personal.standalone, base + '/Zoo.html')
  const standalone = await fetch(manifest.personal.standalone)
  assert.equal(standalone.status, 200)
  assert.match(standalone.headers.get('content-disposition'), /attachment; filename="?Zoo\.html"?/)
  const html = await standalone.text()
  assert.ok(html.includes('window.zooSnapshot = '))
  assert.ok(html.includes("default-src 'none'; script-src 'sha256-"))
  assert.ok(!/<script[^>]+\bsrc=/i.test(html))
  assert.equal(manifest.personal.invite, base + '/viewer.html?invite')
  assert.equal(manifest.author.name, 'Han Su')
  assert.equal(manifest.animal.name, 'Capybara')
  assert.equal(manifest.prompt.minimumGapSeconds, 3600)
  assert.equal(manifest.prompt.event, 'new_conversation')
  assert.match(manifest.prompt.prompt, /an hour/)
  const zh = await (await fetch(url, { headers: { 'Accept-Language': 'zh-CN' } })).json()
  assert.match(zh.prompt.prompt, /一小时没有新对话/)
  assert.equal(zh.animal.name, manifest.animal.name)
  assert.equal((await fetch(url, { headers: { accept: 'text/event-stream' } })).status, 405)
  assert.equal((await fetch(url, { headers: { origin: 'https://unrelated.example' } })).status, 403)
  await client.connect(new StreamableHTTPClientTransport(new URL(url)))
  assert.deepEqual(
    (await client.listTools()).tools.map((t) => t.name),
    ['capi_subscription'],
  )
  const result = await client.callTool({ name: 'capi_subscription', arguments: {} })
  assert.deepEqual(result.structuredContent, manifest)
  assert.deepEqual(
    result.content.slice(1).map((c) => c.resource.uri),
    ['mine.js', 'capi.js', 'greeting.js', 'feed.xml'].map((name) => manifest.files[name]),
  )
  const files = unzipSync(new Uint8Array(await (await fetch(manifest.download)).arrayBuffer()))
  for (const file of [
    ...Object.keys(manifest.files),
    'manifest.json',
    'run.mjs',
    'viewer.html',
    'creators.json',
  ]) {
    assert.ok(files[file]?.length, 'Missing file in the Zoo archive: ' + file)
  }
  assert.deepEqual(
    JSON.parse(Buffer.from(files['creators.json'])),
    await (await fetch(manifest.directory)).json(),
  )
  assert.equal(
    Buffer.from(files['zoo-prompt.md']).toString(),
    await (await fetch(base + '/zoo-prompt.md')).text(),
  )
  assert.equal(Buffer.from(files['zoo-prompt.en.md']).toString(), manifest.instructions)
  assert.equal(Buffer.from(files['zoo-prompt.md']).toString(), zh.instructions)
  assert.deepEqual(JSON.parse(Buffer.from(files['manifest.json'])), manifest)
  const resources = (await client.listResources()).resources
  for (const r of resources) {
    const file = Buffer.from(files[r.name]).toString('utf8')
    assert.equal((await client.readResource({ uri: r.uri })).contents[0].text, file)
    assert.equal(await (await fetch(r.uri)).text(), file)
  }
  assert.ok(files['p5.min.js'].length > 100000)
  assert.equal(
    Buffer.from(files['subscriptions.js']).toString(),
    'window.zooSubscriptions = {"creator_suhan1996":"adopt"}\n',
  )
  assert.deepEqual(JSON.parse(Buffer.from(files['prompt.json'])), manifest.prompt)
  const rss = await (await fetch(manifest.rss)).text()
  assert.equal(Buffer.from(files['feed.xml']).toString(), rss)
  assert.doesNotMatch(rss, /LinkedIn|zoo_web|zoo_mcp|hansu@/)
  assert.deepEqual(await (await fetch(base + '/mcp')).json(), manifest)
})

test('a fresh Codex conversation can request a local p5 gesture only after one full hour', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'zoo test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const file of capiPack('https://example.com').files) writeFileSync(join(dir, file.name), file.text)
  const state = join(dir, 'last-session.json')
  const gesture = join(dir, 'greeting.js')
  const hook = join(dir, 'session.mjs')
  const start = {
    hook_event_name: 'SessionStart',
    source: 'startup',
    session_id: 'private_id',
    transcript_path: 'DO_NOT_READ',
  }
  const run = (event, init = false, now = 7200000) => {
    const result = spawnSync(
      process.execPath,
      ['--import', 'data:text/javascript,Date.now=()=>' + now, hook, ...(init ? ['--init'] : [])],
      { input: JSON.stringify(event), encoding: 'utf8' },
    )
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stderr, '')
    return result.stdout
  }
  const last = () => JSON.parse(readFileSync(state, 'utf8'))
  assert.equal(run({}, true), '')
  assert.deepEqual(last(), { startedAt: 7200000 })
  assert.equal(run({}, true, 7200001), '')
  assert.deepEqual(last(), { startedAt: 7200000 })
  assert.equal(run(start, false, 10799999), '')
  for (const source of ['resume', 'fork', 'compact', 'clear'])
    assert.equal(run({ ...start, source }, false, 14400000), '')
  assert.equal(run({ ...start, hook_event_name: 'UserPromptSubmit' }, false, 14400000), '')
  assert.deepEqual(last(), { startedAt: 10799999 })
  writeFileSync(gesture, 'local edit')
  const greet = JSON.parse(run(start, false, 14399999)).hookSpecificOutput
  assert.equal(greet.hookEventName, 'SessionStart')
  assert.match(greet.additionalContext, /greeting\.js/)
  assert.match(greet.additionalContext, /index\.html#greet/)
  assert.doesNotMatch(greet.additionalContext, /DO_NOT_READ|private_id|https?:\/\//)
  assert.equal(readFileSync(gesture, 'utf8'), 'local edit')
  assert.equal(run(start, false, 14399999), '')
  assert.deepEqual(last(), { startedAt: 14399999 })
  rmSync(state)
  assert.equal(run(start), '')
  assert.deepEqual(last(), { startedAt: 7200000 })
  const adoptions = join(dir, 'subscriptions.js')
  writeFileSync(adoptions, 'window.zooSubscriptions = {}\n')
  assert.equal(run(start, false, 10800000), '')
  assert.deepEqual(last(), { startedAt: 7200000 })
  const legacy = 'window.zooSubscriptions = {"creator_suhan1996":"follow"}\n'
  writeFileSync(adoptions, legacy)
  assert.equal(JSON.parse(run(start, false, 10800000)).hookSpecificOutput.hookEventName, 'SessionStart')
  assert.equal(readFileSync(adoptions, 'utf8'), legacy)
})
