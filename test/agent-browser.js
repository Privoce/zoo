// Run the exact offline download in two unrelated browser profiles. The only
// "host" is a text adapter that never talks to a real AI or scheduling service.
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const file = new URL('../dist/Zoo.html', import.meta.url).href
const browser = await chromium.launch({ channel: process.env.ZOO_BROWSER || 'chrome' })
const errors = [],
  requests = []
mkdirSync('test-results', { recursive: true })

async function profile(width) {
  const page = await browser.newPage({
    locale: 'en-US',
    offline: true,
    reducedMotion: 'reduce',
    viewport: { width, height: 812 },
  })
  page.setDefaultTimeout(5500)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('popup', () => errors.push('unexpected popup'))
  await page.route('**/*', (route) => {
    const req = route.request()
    if (req.url().split('#')[0] === file) return route.continue()
    requests.push([req.method(), req.url()])
    return route.abort()
  })
  await page.addInitScript(() => {
    window.calls = []
    window.zooHost = {
      runAbility: (data) => {
        window.calls.push(data)
        return { text: 'Hello from the test host.' }
      },
    }
    Object.defineProperty(window, 'LanguageModel', { value: undefined })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (text) => (window.copied = text) } })
    const proto = CanvasRenderingContext2D.prototype,
      paint = proto.fillText
    let labels
    proto.fillText = function (text, x, y, ...args) {
      paint.call(this, text, x, y, ...args)
      if (!this.canvas.isConnected) return
      if (!labels) {
        labels = new Map()
        queueMicrotask(() => {
          window.labels = labels
          labels = null
        })
      }
      const m = this.measureText(text)
      const pt = this.getTransform().transformPoint({
        x: x + (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2,
        y,
      })
      labels.set(text, { x: pt.x / devicePixelRatio, y: pt.y / devicePixelRatio })
    }
  })
  await page.goto(file)
  await page.locator('canvas[aria-label="Milo (yours), Capybara"]').waitFor()
  assert.equal(await page.locator('canvas').count(), 1)
  return page
}
async function label(p, text) {
  try {
    return await (await p.waitForFunction((t) => window.labels?.get(t), text)).jsonValue()
  } catch (e) {
    throw Error('Missing ' + text + ' in ' + (await p.evaluate(() => [...window.labels.keys()].join('|'))), {
      cause: e,
    })
  }
}
async function click(p, text) {
  let { x, y } = await label(p, text)
  if (y >= p.viewportSize().height - 10 || (y < 84 && text !== 'Settings' && text !== '•••')) {
    await p.mouse.move(p.viewportSize().width - 37, 400)
    await p.mouse.wheel(0, y - 370)
    await p.waitForFunction((t) => {
      const y = window.labels.get(t)?.y
      return y > 84 && y < innerHeight - 8
    }, text)
    ;({ x, y } = await label(p, text))
  }
  await p.mouse.click(x, y)
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
}
const record = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('zoo:agent:v1:mine:creator_zoo-yuzu')))
const localZoo = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('zoo:local:v1')))
const calls = (page) => page.evaluate(() => window.calls)
async function openSave(p) {
  await click(p, 'Settings')
  await click(p, 'Save Zoo')
  await label(p, 'Export Zoo-state.json')
}
async function pick(p, data) {
  const chosen = p.waitForEvent('filechooser')
  await click(p, 'Import Zoo-state.json')
  await (
    await chosen
  ).setFiles({ name: 'Zoo-state.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) })
}
try {
  const page = await profile(390)
  await click(page, 'Settings')
  await click(page, 'Adopt an animal')
  // New community animals can push Yuzu below the mobile viewport.
  await label(page, 'Capybara')
  await page.mouse.move(340, 400)
  await page.mouse.wheel(0, 10000)
  await click(page, 'Yuzu')
  await click(page, 'Adopt')
  await label(page, 'Meet Yuzu')
  await page.screenshot({ path: 'test-results/onboarding-mobile.png' })
  await click(page, 'Run once')
  await label(page, 'Default line')
  assert.equal((await record(page)).enabled, false)
  assert.deepEqual(await calls(page), [])
  await click(page, 'Allow chat AI')
  await click(page, 'Run once')
  await label(page, 'Hello from the test host.')
  assert.equal((await calls(page)).length, 1)
  assert.equal((await record(page)).enabled, false)
  await click(page, 'On tap')
  await click(page, 'Enable')
  assert.equal((await record(page)).trigger, 'manual')
  await click(page, 'Run ability')
  await label(page, 'Hello from the test host.')
  assert.equal((await calls(page)).length, 2)
  await click(page, 'Memory & tasks')
  await click(page, 'Memory')
  const field = page.getByRole('textbox')
  await field.fill('Private example note')
  await field.press('Enter')
  await click(page, 'Task reference · optional')
  await field.fill('private-task-ref')
  await field.press('Enter')
  await click(page, 'Copy schedule request')
  const schedule = await page.evaluate(() => window.copied)
  assert.match(schedule, /explicit confirmation/)
  assert.doesNotMatch(schedule, /private-task-ref|Private example note|creator_zoo-/)
  await click(page, 'Save')
  await page.keyboard.press('Escape')
  await label(page, 'Run ability')
  await click(page, 'Run ability')
  await label(page, 'Hello from the test host.')
  const sent = await calls(page)
  assert.equal(sent.length, 3)
  assert.doesNotMatch(JSON.stringify(sent), /private-task-ref|Private example note|creator_zoo-/)
  await page.reload()
  await page.locator('canvas[aria-label="Milo (yours), Capybara, Yuzu"]').waitFor()
  await openSave(page)
  await page.screenshot({ path: 'test-results/save-zoo-mobile.png' })
  const downloading = page.waitForEvent('download')
  await click(page, 'Export Zoo-state.json')
  const download = await downloading
  assert.equal(download.suggestedFilename(), 'Zoo-state.json')
  const exported = JSON.parse(readFileSync(await download.path(), 'utf8'))
  assert.deepEqual(exported.agents['creator_zoo-yuzu'], await record(page))
  assert.equal(exported.agents['creator_zoo-yuzu'].memory, 'Private example note')
  assert.equal(exported.agents['creator_zoo-yuzu'].allowHost, true)
  assert.equal(exported.agents['creator_zoo-yuzu'].history.length, 4)
  await click(page, 'Copy save text')
  assert.deepEqual(await page.evaluate(() => JSON.parse(window.copied)), exported)
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('Blocked'))
    window.prompt = () => null
  })
  await click(page, 'Copy save text')
  await click(page, 'Tap to select, then copy')
  const selected = await field.evaluate((input) => input.value.slice(input.selectionStart, input.selectionEnd))
  assert.deepEqual(JSON.parse(selected), exported)
  assert.equal(await field.isEditable(), false)
  assert.doesNotMatch(await page.evaluate(() => [...window.labels.keys()].join('|')), /private-task-ref/)
  const next = await profile(1170)
  const before = await localZoo(next)
  await openSave(next)
  await pick(next, { ...exported, version: 99 })
  await label(next, 'This save needs a different Zoo version.')
  assert.deepEqual(await localZoo(next), before)
  await pick(next, exported)
  await label(next, 'Restore Zoo?')
  assert.deepEqual(await localZoo(next), before)
  await click(next, 'Cancel')
  assert.deepEqual(await localZoo(next), before)
  await label(next, 'Export Zoo-state.json')
  await pick(next, exported)
  await click(next, 'Restore Zoo')
  await next.locator('canvas[aria-label="Milo (yours), Capybara, Yuzu"]').waitFor()
  const imported = await record(next)
  assert.ok(imported.lastVisit >= exported.agents['creator_zoo-yuzu'].lastVisit)
  assert.deepEqual(imported, {
    ...exported.agents['creator_zoo-yuzu'],
    allowHost: false,
    lastVisit: imported.lastVisit,
  })
  await next.reload()
  await next.locator('canvas[aria-label="Milo (yours), Capybara, Yuzu"]').waitFor()
  assert.deepEqual(await calls(next), [])
  assert.equal((await record(next)).allowHost, false)
  await openSave(next)
  await click(next, 'Paste save text')
  await click(next, 'Tap to paste')
  const paste = next.getByRole('textbox')
  await paste.fill(JSON.stringify({ ...exported, pet: { ...exported.pet, name: 'Momo' } }))
  await paste.press('Enter')
  await click(next, 'Review save')
  await click(next, 'Restore Zoo')
  await next.locator('canvas[aria-label="Momo (yours), Capybara, Yuzu"]').waitFor()
  assert.equal((await record(next)).allowHost, false)
  assert.deepEqual(errors, [])
  assert.deepEqual(requests, [['GET', 'https://zoo.voce.chat/api/catalog.json']])
  console.log(
    'Passed opt-in, host simulation, memory, task handoff, export, rejection, confirmation and private profile transfer.',
  )
} finally {
  await browser.close()
}
