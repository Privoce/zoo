// Run independent downloads with fresh browser stores. Only the synthetic
// directory below can reach the extracted runner, even during RSS discovery.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright'
import { capiAssets } from '../src/capi-assets.js'
import { capiPack } from '../src/capi.js'
import { loadCatalog } from '../src/catalog.js'
import { creatorFeed, directoryRss, rss } from '../src/library.js'
import { galleryHandle, galleryIds, localAnimal, localSubscriptions, starterAnimal } from '../public/starter.js'

const origin = 'https://zoo.voce.chat'
// Keep the fixture deterministic as more artists publish profiles.
const handles = new Set(['suhan1996', ...galleryIds.map(galleryHandle)])
const snapshot = loadCatalog().filter(({ author }) => handles.has(author.handle))
const bundle = unzipSync(capiAssets(capiPack(origin, snapshot))['capi.zip'])
const initial = JSON.parse(Buffer.from(bundle['creators.json']))
const future = {
  author: { handle: 'fixture-tern', name: 'Bird Studio', bio: '', links: [] },
  animal: {
    name: 'Tern',
    species: 'fox',
    color: '#1930cc',
    sketch: 'function drawAnimal(p,z) { p.circle(0,0,60) }',
  },
}
const feeds = { '/feed/library.xml': directoryRss([...initial, future], origin) }
for (const { animal, author } of [...initial, future]) {
  const id = 'creator_' + author.handle
  feeds['/feed/' + id + '.xml'] = rss(creatorFeed({ ...animal, author, id }, origin))
}

const browser = await chromium.launch({ channel: process.env.ZOO_BROWSER || 'chrome' })
const errors = []
const root = mkdtempSync(join(tmpdir(), 'zoo-adoption-'))
const runners = []
function kit() {
  const dir = mkdtempSync(join(root, 'kit-'))
  for (const [file, content] of Object.entries(bundle)) writeFileSync(join(dir, file), content)
  writeFileSync(
    join(dir, 'stub.mjs'),
    `
    import {appendFileSync,readFileSync} from 'node:fs'
    const feeds = JSON.parse(readFileSync('feeds.json'))
    const get = globalThis.fetch
    globalThis.fetch = async (url, options) => {
      const {origin,pathname} = new URL(url)
      if (process.argv.includes('--offline') || process.env.TEST_MINE) {
        const mine = String(url) === process.env.TEST_MINE && (options?.method ?? 'GET') === 'GET'
        const live = String(url) === process.env.TEST_LIVE && options?.method === 'PUT'
        if ((mine || live) && options?.redirect === 'error') return get(url, options)
        appendFileSync('unexpected-fetch', pathname + '\\n')
        throw Error('Unexpected network request during local editing')
      }
      if (origin !== '${origin}' || !feeds[pathname]) throw Error('offline')
      return new Response(feeds[pathname])
    }
  `,
  )
  return dir
}
async function start(dir, available = {}, flags = []) {
  writeFileSync(join(dir, 'feeds.json'), JSON.stringify(available))
  const child = spawn(process.execPath, ['--import', './stub.mjs', 'run.mjs', ...flags], {
    cwd: dir,
    env: { PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  runners.push(child)
  const [chunk] = await once(child.stdout, 'data', { signal: AbortSignal.timeout(5000) })
  const base = chunk.toString().trim()
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+\/$/)
  return base
}

async function open(url) {
  const offline = url.startsWith('file:')
  const page = await browser.newPage({ locale: 'en-US', offline })
  page.setDefaultTimeout(6000)
  page.on('pageerror', (err) => errors.push(err.message))
  await page.route('**/*', (route) => {
    const target = new URL(route.request().url())
    if (offline ? target.protocol === 'file:' : target.origin === new URL(url).origin) return route.continue()
    errors.push(target.href)
    return route.abort()
  })
  // Entering a detail panel keeps the selected animal's accessible name.
  // Use its actual painted buttons to wait for the new keyboard targets.
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype
    const text = proto.fillText
    window.painted = new Set()
    proto.fillText = function (label, ...rest) {
      if (this.canvas.isConnected) window.painted.add(label)
      text.call(this, label, ...rest)
    }
  })
  await page.goto(url)
  await page.locator('canvas').waitFor()
  assert.equal(await page.locator('canvas').count(), 1)
  return page
}

// Zoo's single canvas exposes keyboard focus via its accessible label.
async function choose(page, target) {
  const canvas = page.locator('canvas')
  for (let i = 0; i < initial.length * 2 + 10; i++) {
    const before = await canvas.getAttribute('aria-label')
    await page.keyboard.press('Tab')
    await page.waitForFunction(
      (old) => document.querySelector('canvas').getAttribute('aria-label') !== old,
      before,
    )
    if ((await canvas.getAttribute('aria-label')) === target) {
      await page.keyboard.press('Enter')
      return
    }
  }
  assert.fail('Not reachable with Tab: ' + target)
}
async function adopt(base, name, viaSettings = false) {
  const page = await open(viaSettings ? base : base + '?library')
  if (viaSettings) {
    await page.waitForFunction(() => window.painted.has('Settings'))
    assert.equal(await page.evaluate(() => window.painted.has('Adopt an animal')), false)
    await choose(page, 'Settings')
    await page.waitForFunction(() => window.painted.has('My character'))
    await choose(page, 'Adopt an animal')
  }
  await page.locator('canvas[aria-label="Adopt an animal"]').waitFor()
  await page.waitForFunction((name) => window.painted.has(name), name)
  await choose(page, name)
  await page.waitForFunction((name) => {
    const label = document.querySelector('canvas').getAttribute('aria-label')
    return label?.startsWith(name + ' · ')
  }, name)
  const [saved] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'PUT' && r.url() === base + 'subscriptions.js'),
    choose(page, 'Adopt'),
  ])
  assert.equal(saved.status(), 204)
  await page.waitForFunction(() => window.painted.has('Remove from my Zoo'))
  await page.close()
}

async function roster(url, expected) {
  const page = await open(url)
  const offline = url.startsWith('file:')
  await page.waitForFunction(() =>
    document.querySelector('canvas').getAttribute('aria-label')?.includes('Capybara'),
  )
  // The accessible roster still identifies all residents while labels stay hidden.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const visible = await page.evaluate((expected) => expected.filter((name) => window.painted.has(name)), expected)
  assert.deepEqual(visible, [])
  const text = await page.locator('canvas').getAttribute('aria-label')
  const names = text.replace(' (yours)', '').split(offline ? ' / ' : ', ')
  assert.deepEqual(names.sort(), [...expected].sort())
  await page.close()
}

async function checkPreviewBoundary(endpoint, revision) {
  const headers = { 'X-Zoo-Local': '1' }
  const write = {
    Origin: new URL(endpoint).origin,
    'If-Match': revision,
    'Content-Type': 'application/json',
    ...headers,
  }
  const put = async (body, h = write) =>
    (await fetch(endpoint, { method: 'PUT', headers: h, body: JSON.stringify(body) })).status
  const change = { name: 'Kiki' }
  assert.equal((await fetch(endpoint)).status, 403)
  assert.equal((await fetch(endpoint, { headers: { ...headers, Origin: 'null' } })).status, 403)
  assert.equal((await fetch(endpoint + '?other', { headers })).status, 404)
  assert.equal(await put(change, { ...write, Origin: 'https://example.org' }), 403)
  assert.equal(await put(change, { ...write, 'X-Zoo-Local': '' }), 403)
  assert.equal(await put(change, { ...write, 'If-Match': '"stale"' }), 412)
  assert.equal(await put(change, { ...write, 'Content-Type': 'text/plain' }), 415)
  assert.equal(await put({ sketch: 'x'.repeat(19000) }), 413)
  assert.equal(await put({ sketch: 'function drawAnimal(p,z){window.open()}' }), 400)
  assert.equal(await put({ ...change, subscriptions: {} }), 400)
  assert.equal((await fetch(endpoint, { headers })).status, 204)
}

async function chatEdits() {
  const dir = kit()
  for (const file of ['AGENTS.md', 'CLAUDE.md'])
    assert.match(readFileSync(join(dir, file), 'utf8'), /edit\.mjs|AGENTS\.md/)
  const mine = join(dir, 'mine.js')
  const subscriptions = join(dir, 'subscriptions.js')
  const adopted = localSubscriptions({ creator_suhan1996: 'adopt', 'creator_zoo-yuzu': 'adopt' })
  writeFileSync(subscriptions, adopted)
  const base = await start(dir, {}, ['--offline'])
  const viewer = base + 'viewer.html?offline=1'
  function edit(args, patch) {
    return execFileSync(process.execPath, ['--import', './stub.mjs', 'edit.mjs', ...args], {
      cwd: dir,
      env: { TEST_MINE: base + 'mine.js', TEST_LIVE: base + 'preview/' + args[2] },
      input: JSON.stringify(patch),
      encoding: 'utf8',
      stdio: 'pipe',
      timeout: 6000,
    }).trim()
  }
  const show = () => JSON.parse(edit(['show']))
  const preview = (patch) => {
    const url = edit(['preview', base], patch)
    assert.ok(url.startsWith(viewer + '#design=1&'))
    const fragment = new URLSearchParams(new URL(url).hash.slice(1))
    assert.match(fragment.get('revision'), /^[a-f0-9]{64}$/)
    assert.equal(fragment.has('sketch'), false)
    return url
  }
  assert.deepEqual(show(), starterAnimal)
  assert.throws(() => edit(['preview', base], { target: 'creator_zoo-yuzu', name: 'Pip' }))
  const page = await open(base)
  const writes = []
  page.on('request', (request) => {
    if (request.method() !== 'GET') writes.push([request.method(), request.url()])
  })
  const save = async (status) => {
    const [result] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'PUT' && r.url() === base + 'mine.js'),
      choose(page, 'Save'),
    ])
    assert.equal(result.status(), status)
    assert.equal(readFileSync(subscriptions, 'utf8'), adopted)
  }
  // A starter stays a preview until Save, then becomes the AI's local edit target.
  const starter = { name: 'Lumi', species: 'rabbit', color: '#b6a0ef' }
  const rabbit = { ...starter, name: 'Mist', color: '#8ca6d1' }
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (text) => (window.promptText = text) } })
  })
  await choose(page, 'Milo')
  await page.waitForFunction(() => window.painted.has('Choose a starter'))
  await choose(page, 'Choose a starter')
  await page.waitForFunction(() => window.painted.has('Rabbit'))
  await choose(page, 'Rabbit')
  await page.waitForFunction(() => window.painted.has('Lumi') && window.painted.has('Copy to edit this look'))
  assert.equal(await page.evaluate(() => window.painted.has('Save')), false)
  await choose(page, 'Copy to edit this look. Paste into your current AI chat to continue.')
  await page.waitForFunction(() => window.promptText)
  const livePrompt = await page.evaluate(() => window.promptText)
  const live = livePrompt.match(/node edit\.mjs live (http:\/\/127\.0\.0\.1:\d+\/) ([\da-f-]{36})/i)
  assert.equal(live?.[1], base)
  assert.deepEqual(JSON.parse(livePrompt.split('\n').at(-1)), starter)
  const id = live[2]
  const endpoint = base + 'preview/' + id
  const revision = await page.locator('script[src="./mine.js?edit"]').getAttribute('data-revision')
  assert.throws(() => edit(['live', base, 'invalid-session'], rabbit))
  assert.throws(() => edit(['live', base, id], { ...rabbit, id: 'creator_suhan1996' }))
  await checkPreviewBoundary(endpoint, revision)
  for (const design of [{ ...starter, name: 'Haze' }, rabbit]) {
    const response = page.waitForResponse(
      async (r) => r.url() === endpoint && r.status() === 200 && (await r.json()).design.name === design.name,
    )
    edit(['live', base, id], design)
    const result = await response
    assert.equal(result.request().method(), 'GET')
    assert.equal(result.request().headers()['x-zoo-local'], '1')
    assert.deepEqual(await result.json(), { revision, design })
    await page.waitForFunction((name) => window.painted.has(name) && window.painted.has('Save'), design.name)
    assert.deepEqual(writes, [])
    assert.deepEqual(show(), starterAnimal)
  }
  await save(204)
  assert.equal((await fetch(endpoint, { headers: { 'X-Zoo-Local': '1' } })).status, 204)
  await page.locator('canvas[aria-label="Mist · by you"]').waitFor()
  assert.deepEqual(show(), rabbit)
  assert.deepEqual(writes, [['PUT', base + 'mine.js']])
  writes.length = 0

  // The local handoff must stay in this kit, even when the AI has no MCP.
  await choose(page, 'Edit')
  await page.waitForFunction(() => window.painted.has('Copy desktop prompt'))
  const guide = await page.evaluate(() => [...window.painted].join(' '))
  assert.match(guide, /ChatGPT mobile can['’]t open this folder/i)
  assert.match(guide, /zoo\.voce\.chat/)
  await choose(page, 'Copy desktop prompt')
  await page.waitForFunction(() => window.painted.has('Paste into your desktop chat'))
  const prompt = await page.evaluate(() => window.promptText)
  for (const part of ['AGENTS.md', 'node edit.mjs show', 'node edit.mjs preview', new URL(base).origin]) {
    assert.ok(prompt.includes(part), 'Missing local edit instruction ' + part)
  }
  assert.doesNotMatch(
    prompt,
    /https:\/\/|vercel\.app|#design=|design_animal|submit_character|share_link|Original JSON|"species"/,
  )
  assert.deepEqual(writes, [])

  await page.goto(preview({ name: 'Pip', species: 'fox', color: '#91d9bd' }))
  await page.waitForFunction(() => window.painted.has('Pip') && window.painted.has('Save'))
  assert.equal(page.url(), viewer)
  assert.deepEqual(writes, [])
  assert.equal(readFileSync(mine, 'utf8'), localAnimal(rabbit))

  // The AI wrote a newer design to disk while this preview was still open.
  const newer = {
    name: 'Echo',
    species: 'deer',
    color: '#7595ad',
    sketch: 'function drawAnimal(p,z) { p.fill(z.color); p.circle(0,0,44) }',
  }
  writeFileSync(mine, localAnimal(newer))
  await save(412)
  await page.waitForFunction(() => window.painted.has('File changed. Reload before saving.'))
  assert.equal(readFileSync(mine, 'utf8'), localAnimal(newer))
  await page.reload()
  await page.locator('canvas[aria-label="Echo (yours), Capybara, Yuzu"]').waitFor()

  // A cumulative follow-up patch must keep the original drawing, even
  // though neither prompt nor preview URL contains the owner's sketch.
  assert.deepEqual(show(), newer)
  const patch = { color: '#98ff98' }
  await page.goto(preview(patch))
  await page.waitForFunction(() => window.painted.has('Save'))
  const finalPatch = { ...patch, name: 'Rae' }
  await page.goto(preview(finalPatch))
  await page.waitForFunction(() => window.painted.has('Rae') && window.painted.has('Save'))
  assert.equal(readFileSync(mine, 'utf8'), localAnimal(newer))
  await save(204)
  await page.locator('canvas[aria-label="Rae (yours), Capybara, Yuzu"]').waitFor()
  assert.deepEqual(show(), { ...newer, ...finalPatch })
  assert.deepEqual(writes, [
    ['PUT', base + 'mine.js'],
    ['PUT', base + 'mine.js'],
  ])
  await page.close()
  await roster(pathToFileURL(join(dir, 'index.html')).href, ['Rae', 'Capybara', 'Yuzu'])
  assert.equal(existsSync(join(dir, 'unexpected-fetch')), false, 'local editing must not make outbound requests')
}

try {
  await chatEdits()
  const first = kit(),
    second = kit()
  const pet = localAnimal({ name: 'Pip', species: 'rabbit', color: '#aa33ff' })
  writeFileSync(join(first, 'mine.js'), pet)
  // The second kit was upgraded in place. Its original file should remain
  // readable and the next local edit should use the current adoption format.
  writeFileSync(join(second, 'subscriptions.js'), 'window.zooSubscriptions = {"creator_suhan1996":"follow"}\n')
  const a = await start(first, feeds),
    b = await start(second)
  await adopt(a, 'Milo')
  await adopt(a, 'Yuzu', true)
  await roster(b, ['Milo', 'Capybara'])
  await adopt(b, 'Vela')
  await adopt(a, 'Tern')
  assert.equal(readFileSync(join(first, 'mine.js'), 'utf8'), pet)
  assert.equal(
    readFileSync(join(first, 'subscriptions.js'), 'utf8'),
    localSubscriptions({
      creator_suhan1996: 'adopt',
      'creator_zoo-milo': 'adopt',
      'creator_zoo-yuzu': 'adopt',
      'creator_fixture-tern': 'adopt',
    }),
  )
  assert.equal(
    readFileSync(join(second, 'subscriptions.js'), 'utf8'),
    localSubscriptions({
      creator_suhan1996: 'adopt',
      'creator_zoo-vela': 'adopt',
    }),
  )
  // Keep the old ports occupied so these fresh launches must use different origins.
  for (const [dir, names] of [
    [first, ['Pip', 'Capybara', 'Milo', 'Yuzu', 'Tern']],
    [second, ['Milo', 'Capybara', 'Vela']],
  ]) {
    await roster(await start(dir), names)
    await roster(pathToFileURL(join(dir, 'index.html')).href, names)
  }
  // A retired subscription must not grant permission to adopt its replacement.
  const legacy = kit()
  writeFileSync(join(legacy, 'mine.js'), pet)
  writeFileSync(
    join(legacy, 'subscriptions.js'),
    'window.zooSubscriptions = {"creator_suhan1996":"adopt","creator_zoo-sumi":"adopt"}\n',
  )
  await roster(await start(legacy, feeds), ['Pip', 'Capybara'])
  await roster(pathToFileURL(join(legacy, 'index.html')).href, ['Pip', 'Capybara'])
  assert.deepEqual(errors, [])
  console.log('Passed local chat edits, stale preview rejection, independent adoptions, RSS and offline restart.')
} finally {
  await browser.close()
  for (const child of runners) {
    if (child.exitCode !== null || child.signalCode !== null) continue
    const done = once(child, 'exit')
    child.kill()
    await done
  }
  rmSync(root, { recursive: true, force: true })
}
