// No public requests. Serve both releases from the same local build.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import { localAnimal, localSubscriptions } from '../public/starter.js'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { site } from '../public/origins.js'

const dist = (path) => fileURLToPath(new URL('../dist/' + path, import.meta.url))
const file = new URL('../dist/Zoo.html', import.meta.url).href
const current = JSON.parse(readFileSync(dist('version.json')))
const version = createHash('sha256')
  .update('next-' + current.version)
  .digest('hex')
const moduleURL = site + '/runtime/' + version + '/viewer.js'
const updated = (path) => readFileSync(dist(path), 'utf8').replaceAll(current.version, version)
const viewer = updated('runtime/' + current.version + '/viewer.js')
const next = { ...current, version, viewer: 'sha256-' + createHash('sha256').update(viewer).digest('base64') }
const saved = {
  pet: { name: 'Juniper', species: 'fox', color: '#91d9bd' },
  subscriptions: { creator_suhan1996: 'adopt', 'creator_zoo-yuzu': 'adopt' },
  imports: [],
}
const headers = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' }
const browser = await chromium.launch({ channel: process.env.ZOO_BROWSER || 'chrome' })

async function checkUpdate(address) {
  const standalone = address === file
  const local = standalone || address.startsWith('http://127.0.0.1:')
  const page = await browser.newPage({ locale: 'en-US', reducedMotion: 'reduce' })
  page.setDefaultTimeout(6000)
  await page.clock.install()
  const errors = []
  let checks = 0
  let loads = 0
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('load', () => loads++)
  await page.route('**/*', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (standalone && url.href === file) return route.continue()
    if (local && !standalone && url.origin === new URL(address).origin && request.method() === 'GET')
      return route.continue()
    if (request.method() === 'GET' && url.origin === site) {
      if (url.href === site + '/version.json') {
        checks++
        return route.fulfill({ json: checks === 1 ? current : next, headers })
      }
      if (local && url.href === moduleURL) {
        if (checks === 2) return route.abort('internetdisconnected')
        return route.fulfill({ body: viewer, contentType: 'text/javascript', headers })
      }
      if (!local && url.pathname === '/zoo-data.js' && checks >= 2) {
        return route.fulfill({ body: updated('zoo-data.js'), contentType: 'text/javascript', headers })
      }
      if (url.pathname === '/api/catalog.json' || (!local && /^\/[\w.-]+\.(js|html)$/.test(url.pathname))) {
        return route.fulfill({ path: dist(url.pathname.slice(1)), headers })
      }
    }
    errors.push('Unexpected request ' + request.url())
    return route.abort()
  })
  // Seed once. Reloading must restore the actual saved data, never recreate the fixture.
  await page.addInitScript((initial) => {
    if (sessionStorage.seeded) return
    localStorage.setItem('zoo:local:v1', JSON.stringify(initial))
    sessionStorage.seeded = '1'
  }, saved)
  const roster = page.locator('canvas[aria-label="Juniper (yours), Capybara, Yuzu"]')
  const panel = page.locator('canvas[aria-label="Juniper · by you"]')
  await page.goto(address)
  await (local ? roster : panel).waitFor()
  assert.equal(await page.evaluate(() => window.zooRelease), current.version)
  await page.clock.fastForward(540000)
  assert.equal(checks, 0, 'Opening Zoo does not immediately check for a release')

  async function tick(ms) {
    const checked = page.waitForResponse(site + '/version.json')
    await page.clock.fastForward(ms)
    await (await checked).finished()
  }
  await tick(60001)
  assert.equal(checks, 1)
  assert.equal(loads, 1, 'An unchanged release does not reload the viewer')
  const failedDownload = local && page.waitForEvent('requestfailed', (req) => req.url() === moduleURL)
  await tick(600001)
  assert.equal(checks, 2)
  if (local) {
    await failedDownload
    assert.equal(loads, 1, 'An interrupted download leaves the current Zoo running')
    assert.ok(await roster.isVisible())
    await tick(600001)
    await page.waitForFunction((expected) => window.zooRelease === expected, version)
    assert.equal(page.url(), address)
    const script = page.locator('script[src="' + moduleURL + '"]')
    assert.equal(await script.getAttribute('integrity'), next.viewer)
    assert.equal(await script.getAttribute('crossorigin'), 'anonymous')
    assert.equal(await script.getAttribute('type'), 'module')
  } else {
    await page.clock.fastForward(3000)
    assert.equal(loads, 1, 'An open character panel defers the upgrade')
    assert.ok(await panel.isVisible())
    await Promise.all([page.waitForEvent('load'), page.keyboard.press('Escape')])
  }
  await roster.waitFor()
  assert.equal(loads, 2)
  assert.equal(await page.evaluate(() => window.zooRelease), version)
  assert.equal(await page.locator('canvas').count(), 1)
  const expected = local && !standalone ? { ...saved, folderSubscriptions: true } : saved
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('zoo:local:v1'))), expected)
  if (standalone) {
    await page.context().setOffline(true)
    await page.reload()
    await roster.waitFor()
    assert.equal(await page.evaluate(() => window.zooRelease), current.version, 'Offline uses the bundled viewer')
    await page.clock.fastForward(600001)
    assert.equal(checks, 3, 'No release checks while offline')
  }
  assert.deepEqual(errors, [])
  await page.close()
}

try {
  await checkUpdate(site + '/viewer.html?mine')
  await checkUpdate(file)
  const dir = mkdtempSync(join(tmpdir(), 'Zoo upgrade-'))
  const launch = (...args) =>
    execFileSync(process.execPath, ['launch.mjs', ...args], {
      cwd: dir,
      env: { ...process.env, PORT: '0' },
      timeout: 8000,
    })
      .toString()
      .trim()
  try {
    const kit = unzipSync(readFileSync(dist('capi/capi.zip')))
    for (const [name, bytes] of Object.entries(kit)) writeFileSync(join(dir, name), bytes)
    const mine = localAnimal(saved.pet),
      subscriptions = localSubscriptions(saved.subscriptions)
    writeFileSync(join(dir, 'mine.js'), mine)
    writeFileSync(join(dir, 'subscriptions.js'), subscriptions)
    await checkUpdate(launch())
    assert.equal(readFileSync(join(dir, 'mine.js'), 'utf8'), mine)
    assert.equal(readFileSync(join(dir, 'subscriptions.js'), 'utf8'), subscriptions)
  } finally {
    launch('--stop')
    rmSync(dir, { recursive: true, force: true })
  }
  console.log('Web, folder and single-file Zoo passed timed updates, editor deferral and saved animal recovery.')
} finally {
  await browser.close()
}
