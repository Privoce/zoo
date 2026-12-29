import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveObjectURL } from 'node:buffer'
import { exportSave } from '../public/export-save.js'
import { starterAnimal } from '../public/starter.js'

const defaults = { pet: starterAnimal, subscriptions: { creator_suhan1996: 'adopt' } }
const prefix =
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'">' +
  '<script type="application/json" id="zoo-data">'
const suffix = '</script><script>/* unchanged player */</script>'
const template = prefix + JSON.stringify(defaults) + suffix

function browser(t) {
  const ui = { saved: null, html: template, children: [], requests: [], downloads: [] }
  const globals = {
    localStorage: { getItem: () => JSON.stringify(ui.saved) },
    document: {
      createElement: (tag) => ({
        tag,
        setAttribute() {},
        addEventListener(event, fn) {
          this[event] = fn
        },
        click() {
          ui.downloads.push({ name: this.download, blob: resolveObjectURL(this.href) })
        },
      }),
    },
    fetch: async (url, opts) => {
      ui.requests.push([url, opts])
      return new Response(ui.html, { status: ui.status || 200 })
    },
  }
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous)
      else delete globalThis[key]
    })
  }
  t.mock.method(globalThis, 'setTimeout', (release) => t.after(release))
  ui.mount = () => exportSave({ append: (...items) => ui.children.push(...items) })
  return ui
}

test('new, default or unreadable saves leave the landing page untouched', (t) => {
  const ui = browser(t)
  for (const save of [
    null,
    defaults,
    { ...defaults, imports: [{ name: 'Private' }] },
    { ...defaults, subscriptions: { creator_suhan1996: 'follow' } },
    { ...defaults, pet: { ...starterAnimal, sketch: 'alert(1)' } },
    { ...defaults, subscriptions: { invalid: 'adopt' } },
  ]) {
    ui.saved = save
    ui.mount()
  }
  assert.deepEqual(ui.children, [])
  assert.deepEqual(ui.requests, [])
})

test('only a click fetches the public file and inserts the latest animal and adoptions locally', async (t) => {
  const ui = browser(t)
  ui.saved = { ...defaults, subscriptions: {} }
  ui.mount()
  const [button, note] = ui.children
  assert.equal(button.tag, 'button')
  assert.match(note.textContent, /only your character and adoptions|仅包含你的动物和领养记录/)
  assert.deepEqual(ui.requests, [])
  const pet = {
    ...starterAnimal,
    name: '小米',
    sketch: 'function drawAnimal(p,z){/* $& */if(z.t<2){p.circle(0,5,3)}}',
  }
  ui.saved = {
    pet: { ...pet, id: 'private' },
    subscriptions: { 'creator_zoo-yuzu': 'follow' },
    ability: { prompt: 'private' },
    imports: [{ name: 'Private' }],
  }
  await Promise.all([button.click(), button.click()])
  assert.equal(ui.requests.length, 1)
  const [[url, options]] = ui.requests
  assert.equal(url, '/Zoo.html')
  assert.equal(options.method, 'GET')
  assert.equal(options.body, undefined)
  assert.equal(options.credentials, 'omit')
  assert.equal(options.referrerPolicy, 'no-referrer')
  assert.equal(options.redirect, 'error')
  assert.equal(ui.downloads.length, 1)
  const [{ name, blob }] = ui.downloads
  assert.equal(name, 'Zoo.html')
  const expected = JSON.stringify({ pet, subscriptions: { 'creator_zoo-yuzu': 'adopt' } })
  assert.equal(await blob.text(), prefix + expected.replaceAll('<', '\\u003c') + suffix)
})

test('bad downloads or a cleared save cannot create a file and allow retry', async (t) => {
  const ui = browser(t)
  ui.saved = { ...defaults, pet: { ...starterAnimal, name: 'Pip' } }
  ui.mount()
  const [button] = ui.children
  for (const html of ['No file', template + template, prefix + '{}' + suffix, prefix]) {
    ui.html = html
    await button.click()
    assert.equal(button.disabled, false)
  }
  ui.status = 503
  ui.html = template
  await button.click()
  ui.status = 200
  ui.saved = null
  await button.click()
  assert.equal(ui.downloads.length, 0)
  assert.equal(ui.requests.length, 5)
})
