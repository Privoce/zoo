// Run independent downloads with fresh browser stores. Only the synthetic
// directory below can reach the extracted runner, even during RSS discovery.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright'
import { capiAssets } from '../src/capi-assets.js'
import { capiPack } from '../src/capi.js'
import { loadCatalog } from '../src/catalog.js'
import { creatorFeed, directoryRss, rss } from '../src/library.js'
import { galleryHandle, galleryIds, localAnimal, localSubscriptions } from '../public/starter.js'

const origin = 'https://zoo-mcp-library.vercel.app'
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
    import {readFileSync} from 'node:fs'
    const feeds = JSON.parse(readFileSync('feeds.json'))
    globalThis.fetch = async url => {
      const {origin,pathname} = new URL(url)
      if (origin !== '${origin}' || !feeds[pathname]) throw Error('offline')
      return new Response(feeds[pathname])
    }
  `,
  )
  return dir
}
async function start(dir, available = {}) {
  writeFileSync(join(dir, 'feeds.json'), JSON.stringify(available))
  const child = spawn(process.execPath, ['--import', './stub.mjs', 'run.mjs'], {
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
    assert.equal(await page.evaluate(() => window.painted.has('Library')), false)
    await choose(page, 'Settings')
    await page.waitForFunction(() => window.painted.has('My character'))
    await choose(page, 'Library')
  }
  await page.locator('canvas[aria-label="Library"]').waitFor()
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
  await page.waitForFunction(() => window.painted.has('Remove from Zoo'))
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

async function chatEdits() {
  const dir = kit()
  const mine = join(dir, 'mine.js')
  const subscriptions = join(dir, 'subscriptions.js')
  const adopted = localSubscriptions({ creator_suhan1996: 'adopt', 'creator_zoo-yuzu': 'adopt' })
  writeFileSync(subscriptions, adopted)
  const base = await start(dir, feeds)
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
  const viewer = base + 'viewer.html'
  // The local handoff must stay in this kit, even when the AI has no MCP.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (text) => (window.promptText = text) } })
  })
  await choose(page, 'Milo')
  await page.waitForFunction(() => window.painted.has('Edit'))
  await choose(page, 'Edit')
  await page.waitForFunction(() => window.painted.has('Copy prompt'))
  await choose(page, 'Copy prompt')
  const prompt = await page.evaluate(() => window.promptText)
  assert.ok(prompt.includes(viewer + '#design=1&color=b7a4df'))
  assert.doesNotMatch(prompt, /vercel\.app|submit_character|share_link/)
  assert.deepEqual(writes, [])

  await page.goto(viewer + '#design=1&name=Pip&species=fox&color=91d9bd')
  await page.waitForFunction(() => window.painted.has('Pip') && window.painted.has('Save'))
  assert.equal(page.url(), viewer)
  assert.deepEqual(writes, [])
  assert.deepEqual(readFileSync(mine), Buffer.from(bundle['mine.js']))

  // The AI wrote a newer design to disk while this preview was still open.
  const newer = { name: 'Echo', species: 'deer', color: '#7595ad' }
  writeFileSync(mine, localAnimal(newer))
  await save(412)
  await page.waitForFunction(() => window.painted.has('File changed. Reload before saving.'))
  assert.equal(readFileSync(mine, 'utf8'), localAnimal(newer))
  await page.reload()
  await page.locator('canvas[aria-label="Echo (yours), Capybara, Yuzu"]').waitFor()

  // Approving a fresh rename preserves the local artwork and all adoptions.
  await page.goto(viewer + '#design=1&name=Rae')
  await page.waitForFunction(() => window.painted.has('Rae') && window.painted.has('Save'))
  assert.equal(readFileSync(mine, 'utf8'), localAnimal(newer))
  await save(204)
  await page.locator('canvas[aria-label="Rae (yours), Capybara, Yuzu"]').waitFor()
  assert.equal(readFileSync(mine, 'utf8'), localAnimal({ ...newer, name: 'Rae' }))
  assert.deepEqual(writes, [
    ['PUT', base + 'mine.js'],
    ['PUT', base + 'mine.js'],
  ])
  await page.close()
  await roster(pathToFileURL(join(dir, 'index.html')).href, ['Rae', 'Capybara', 'Yuzu'])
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
