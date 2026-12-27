import { spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import { createZoo } from '../src/server.js'
import { capiPack } from '../src/capi.js'

test('the public start link, static manifest and offline download agree on the bundled files', async (t) => {
  const http = createServer().listen(0, '127.0.0.1')
  await once(http, 'listening')
  const base = 'http://127.0.0.1:' + http.address().port
  const zoo = createZoo({ base })
  http.on('request', zoo.app)
  t.after(() => {
    http.close()
    zoo.close()
  })
  const manifest = await (await fetch(base + '/capi/manifest.json')).json()
  assert.equal(manifest.personal.start, base + '/start')
  assert.equal(manifest.personal.local.check, 'node --version')
  assert.equal(manifest.personal.local.nodeMajor, 24)
  assert.equal(manifest.personal.local.fallback, 'Zoo.html')
  assert.equal(manifest.personal.local.start, 'node launch.mjs')
  assert.equal(manifest.personal.local.stop, 'node launch.mjs --stop')
  assert.equal(manifest.personal.local.foreground, 'node run.mjs --offline')
  assert.doesNotMatch(JSON.stringify(manifest), /"mcp":|\/mcp\b/i)
  const start = await fetch(manifest.personal.start)
  assert.equal(start.status, 200)
  assert.match(start.headers.get('content-type'), /text\/html/)
  const guide = await start.text()
  for (const hint of [
    manifest.personal.local.start,
    manifest.personal.local.inspect,
    'https://zoo.voce.chat/capi/capi.zip',
    'https://zoo.voce.chat/Zoo.html',
    'https://zoo.voce.chat/start',
    'zoo-prompt.en.md',
    'zoo-prompt.md',
  ])
    assert.ok(guide.includes(hint), hint)
  assert.doesNotMatch(guide, /\bMCP\b/i)
  assert.ok(manifest.instructions.includes('https://zoo.voce.chat/capi/capi.zip'))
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
  const zh = capiPack(base, undefined, 'zh').manifest
  assert.match(zh.prompt.prompt, /一小时没有新对话/)
  assert.equal(zh.animal.name, manifest.animal.name)
  const files = unzipSync(new Uint8Array(await (await fetch(manifest.download)).arrayBuffer()))
  assert.equal(Buffer.from(files[manifest.personal.local.fallback]).toString(), html)
  for (const file of [
    ...Object.keys(manifest.files),
    'manifest.json',
    'launch.mjs',
    'run.mjs',
    'viewer.html',
    'creators.json',
  ]) {
    assert.ok(files[file]?.length, 'Missing file in the Zoo archive: ' + file)
  }
  for (const file of ['AGENTS.md', 'zoo-prompt.en.md', 'zoo-prompt.md']) {
    const instructions = Buffer.from(files[file]).toString()
    assert.ok(instructions.includes(manifest.personal.local.check), file)
    assert.ok(
      instructions.indexOf(manifest.personal.local.check) < instructions.indexOf(manifest.personal.local.start),
      file,
    )
    assert.match(instructions, /Never install or upgrade anything|不要安装或升级任何软件/)
    assert.ok(instructions.includes('~/Zoo/Zoo.html'), file)
    assert.ok(instructions.includes(manifest.personal.local.start), file)
    assert.ok(instructions.includes(manifest.personal.local.stop), file)
    assert.ok(instructions.includes(manifest.personal.local.foreground), file)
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
  for (const [name, uri] of Object.entries(manifest.files)) {
    const response = await fetch(uri)
    assert.equal(response.status, 200, uri)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from(files[name]), name)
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
