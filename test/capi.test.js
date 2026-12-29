import { once } from 'node:events'
import { createServer } from 'node:http'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import { createZoo } from '../src/server.js'
import { capiPack } from '../src/capi.js'
import { returnPrompt, template } from '../public/abilities.js'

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
  assert.deepEqual(manifest.personal.local, {
    guide: 'AGENTS.md',
    start: 'Zoo.html',
    download: manifest.personal.standalone,
  })
  assert.doesNotMatch(JSON.stringify(manifest), /"mcp":|\/mcp\b/i)
  const start = await fetch(manifest.personal.start)
  assert.equal(start.status, 200)
  assert.match(start.headers.get('content-type'), /text\/html/)
  const guide = await start.text()
  for (const hint of [
    manifest.personal.local.start,
    '~/Zoo/Zoo.html',
    'https://zoo.voce.chat/Zoo.html',
    'https://zoo.voce.chat/start',
    'zoo-prompt.en.md',
    'zoo-prompt.md',
  ])
    assert.ok(guide.includes(hint), hint)
  assert.doesNotMatch(guide, /\bMCP\b/i)
  assert.ok(manifest.instructions.includes('https://zoo.voce.chat/Zoo.html'))
  assert.equal(manifest.personal.library, base + '/creators.json')
  assert.equal(manifest.personal.viewer, base + '/Zoo.html')
  assert.equal(manifest.personal.chatgptSetup, base + '/start')
  assert.equal(manifest.personal.standalone, base + '/Zoo.html')
  const standalone = await fetch(manifest.personal.standalone)
  assert.equal(standalone.status, 200)
  assert.match(standalone.headers.get('content-disposition'), /attachment; filename="?Zoo\.html"?/)
  const html = await standalone.text()
  assert.ok(html.includes('window.zooSnapshot = '))
  assert.ok(html.includes("default-src 'none'; script-src 'sha256-"))
  assert.ok(!/<script[^>]+\bsrc=/i.test(html))
  assert.equal(manifest.personal.invite, base + '/')
  assert.equal(manifest.author.name, 'Han Su')
  assert.equal(manifest.animal.name, 'Capybara')
  const zh = capiPack(base, undefined, 'zh').manifest
  assert.equal(zh.animal.name, manifest.animal.name)
  const files = unzipSync(new Uint8Array(await (await fetch(manifest.download)).arrayBuffer()))
  assert.equal(Buffer.from(files[manifest.personal.local.start]).toString(), html)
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
    assert.ok(instructions.includes('~/Zoo/Zoo.html'), file)
    assert.ok(instructions.includes('Zoo-state.json'), file)
    assert.match(instructions, /Just adopt|仅领养/)
    assert.ok(instructions.includes('https://zoo.voce.chat/Zoo.html'), file)
    assert.doesNotMatch(instructions, /node (?:--version|\w+\.mjs)|127\.0\.0\.1|localhost|capi\.zip/i, file)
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
  for (const obsolete of ['hooks.json', 'session.mjs', 'last-session.json']) {
    assert.equal(Object.hasOwn(files, obsolete), false)
    assert.equal(Object.hasOwn(manifest.files, obsolete), false)
    assert.equal((await fetch(base + '/capi/' + obsolete)).status, 404)
  }
  const rss = await (await fetch(manifest.rss)).text()
  assert.equal(Buffer.from(files['feed.xml']).toString(), rss)
  assert.doesNotMatch(rss, /LinkedIn|zoo_web|zoo_mcp|hansu@/)
})

test('Capybara packages the same opt-in return rule as the local app in both languages', () => {
  for (const language of ['en', 'zh']) {
    const { files, manifest } = capiPack('https://example.com', undefined, language)
    const { prompt } = manifest
    const ability = template({ ...manifest.animal, id: manifest.id }, language)
    assert.equal(prompt.event, 'return')
    assert.equal(prompt.trigger, ability.trigger)
    assert.equal(prompt.prompt, ability.prompt)
    assert.equal(prompt.line, 'capi capi')
    assert.equal(prompt.action, returnPrompt(language))
    assert.match(prompt.action, /capi capi/)
    assert.match(prompt.action, /#greet/)
    const en = language === 'en'
    assert.match(prompt.action, en ? /preceding assistant reply/ : /上一条助手回复/)
    assert.match(prompt.action, en ? /already showed a playable Zoo/ : /已经展示可互动的 Zoo/)
    assert.match(prompt.action, en ? /absent or disabled/ : /未领养.*已停用/)
    assert.match(prompt.action, en ? /Ordinary follow-ups and page refreshes/ : /普通追问和刷新页面/)
    assert.match(prompt.action, en ? /Never repeat on the same return/ : /同一次返回不要重复触发/)
    assert.equal(Object.hasOwn(prompt, 'minimumGapSeconds'), false)
    assert.doesNotMatch(JSON.stringify(prompt), /3600|new_conversation|SessionStart|an hour|一小时/)
    assert.deepEqual(JSON.parse(files.find((f) => f.name === 'prompt.json').text), prompt)
    assert.match(files.find((f) => f.name === 'greeting.js').text, /window\.capiGreeting = function/)
  }
})
