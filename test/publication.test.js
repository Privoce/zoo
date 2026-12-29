import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { submissionDraft, submitCharacter, setupPrompt, setupSummary } from '../public/design.js'
import { socialPages } from '../public/social.js'
import { guestCard } from '../src/guest.js'
import { makeGuestPost, postID, verifyGuestPost } from '../src/posts.js'

const drawing = {
  name: 'Nori',
  species: 'cat',
  color: '#484bf4',
  sketch: 'function drawAnimal(p, z) { p.fill(z.color); p.circle(0, 0, 60) }',
}
const pet = {
  ...drawing,
  id: 'mine',
  ability: { trigger: 'arrival', prompt: 'Private prompt', line: 'Private phrase' },
  author: { handle: 'Private', name: 'Private', bio: 'Private', email: 'Private@example.org' },
  links: ['https://private.example.org/'],
  feedKey: 'zoo_feed_private',
}
const en = (text) => text
const zh = (_, text) => text

test('both setup prompts carry the complete iPhone preview plan without sending the inviter’s Zoo', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  const home = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8')
  for (const translate of [en, zh]) {
    const text = setupPrompt(translate)
    const [summary, request, preview, save] = text.split('\n\n')
    assert.equal(summary, setupSummary(translate))
    assert.equal(summary.split('\n')[1], 'https://zoo.voce.chat/start')
    assert.match(
      request,
      translate(/directly in your first reply.*interactive JavaScript app/, /第一次回复.*JavaScript 互动应用/),
    )
    assert.match(
      request,
      translate(/ChatGPT.*iPhone.*skip the HTML attachment viewer/, /ChatGPT.*iPhone.*跳过 HTML 附件预览/),
    )
    assert.match(request, translate(/unchanged copy/, /保留原文件/))
    assert.match(request, translate(/coding apps.*built-in preview/, /编程工具.*内置预览/))
    assert.ok(request.includes('https://zoo.voce.chat/Zoo.html'))
    for (const required of [
      '<main data-zoo-chat></main>',
      'https://zoo.voce.chat/chat.js',
      'p5.js',
      translate('mobile layout', '手机屏幕'),
      translate('inline the full bundle', '内嵌'),
      translate('animations, tap and drag', '动画、点按和拖动'),
      translate('live updates and publishing off', '关闭在线更新与发布'),
    ])
      assert.ok(preview.includes(required), required)
    assert.match(save, translate(/Restore.*Zoo-state\.json.*private preview/, /私人预览.*恢复.*Zoo-state\.json/))
    assert.match(save, translate(/session memory.*export before closing/, /会话内存.*关闭前导出/))
    assert.match(
      save,
      translate(/No server, external browser or mockups/, /不要启动服务、打开外部浏览器或仿制动物/),
    )
    assert.ok(readme.includes('\n' + text + '\n'))
    const escaped = text
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('\n', '<br />')
    assert.ok(home.includes(escaped))
    assert.ok(!home.includes('<main data-zoo-chat>'))
    assert.doesNotMatch(
      text,
      /mcp|token|creator_|zoo_feed_|private\.example|viewer\.html|127\.0\.0\.1|localhost|Node\.js|install|upgrade|安装|升级/i,
    )
  }
})

test('author credit and public drawing are the entire proposal', () => {
  const draft = submissionDraft({ ...pet, sketch: pet.sketch + ' // private' }, ' River ')
  assert.deepEqual(draft, { author: { name: 'River' }, animal: drawing })
  for (const credit of [null, '', '   ', 'a'.repeat(37), 'zoo_web_secret', 'ab\u202e'])
    assert.throws(() => submissionDraft(pet, credit))
  assert.throws(() => submissionDraft({ ...pet, id: 'creator_else' }, 'River'))
  assert.throws(() =>
    submissionDraft(
      { ...pet, sketch: 'function drawAnimal(p,z){let zoo_feed_private=1;p.circle(0,0,50)}' },
      'River',
    ),
  )
})

test('review is local until confirmed, and double clicking only sends the previewed fields once', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ state: 'queued' }, { status: 202 }),
  )
  const actions = new Map()
  const s = { page: 'publish', data: {}, me: { pet } }
  function show() {
    actions.clear()
    socialPages({
      s,
      net: { standalone: true },
      theme: {},
      ui: {},
      L: en,
      block() {},
      gap() {},
      getY: () => 0,
      drawPreview() {},
      open: (page, data) => Object.assign(s, { page, data }),
      button: (key, f) => actions.set(key, f),
      input: (key, title, value, change) => change('River'),
    })
  }
  show()
  actions.get('Review')()
  show()
  assert.equal(fetch.mock.callCount(), 0)
  s.me.pet = { ...pet, color: '#ee4422' }
  await assert.rejects(actions.get('Submit for review')(), /animal changed/)
  assert.equal(fetch.mock.callCount(), 0)
  s.me.pet = pet
  await Promise.all([actions.get('Submit for review')(), actions.get('Submit for review')()])
  assert.equal(fetch.mock.callCount(), 1)
  const [url, init] = fetch.mock.calls[0].arguments
  assert.equal(url, 'https://zoo.voce.chat/api/characters')
  assert.equal(init.method, 'POST')
  assert.equal(init.credentials, 'omit')
  assert.equal(init.referrerPolicy, 'no-referrer')
  assert.equal(init.redirect, 'error')
  assert.deepEqual(JSON.parse(init.body), { author: { name: 'River' }, animal: drawing, confirmPublic: true })
  assert.equal(s.data.done, true)
})

test('the direct client handles errors without reporting a successful submission', async (t) => {
  const draft = submissionDraft(pet, 'River')
  for (const [status, state] of [
    [400, 'invalid'],
    [429, 'limited'],
    [503, 'unavailable'],
    [200, 'other'],
  ]) {
    const fake = t.mock.method(globalThis, 'fetch', async () => Response.json({ state }, { status }))
    await assert.rejects(submitCharacter(draft, false))
    assert.equal(fake.mock.calls[0].arguments[0], '/api/characters')
    fake.mock.restore()
  }
})

test('a link note goes to the clipboard only on request', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('Unexpected network')
  })
  const notes = [],
    actions = new Map()
  socialPages({
    s: { page: 'share', data: {}, me: { pet } },
    theme: {},
    ui: {},
    L: en,
    block() {},
    input: (key, title, value, change) => change(key === 'url' ? 'https://example.org/x' : 'Hello'),
    button: (key, f) => actions.set(key, f),
    clipboard: (text) => notes.push(text),
  })
  assert.deepEqual(notes, [])
  actions.get('Copy link note')()
  assert.deepEqual(notes, ['Nori\nHello\nhttps://example.org/x'])
  assert.equal(fetch.mock.callCount(), 0)
})

test('link cards are bound to a published guest and stable across retries', () => {
  const owner = guestCard({ animal: drawing, author: { name: 'River' } })
  const { handle } = owner.author
  const fields = { url: 'https://example.org/photo.jpg' }
  const original = makeGuestPost(handle, fields, '2026-01-04T05:06:07.000Z')
  const retry = makeGuestPost(handle, fields)
  assert.equal(original.post.category, 'image')
  assert.equal(original.post.title, 'example.org')
  assert.equal(postID(original), postID(retry))
  assert.equal(original.post.id, retry.post.id)
  assert.deepEqual(verifyGuestPost(original, [owner]), original)
  assert.throws(() => verifyGuestPost(original, []))
  assert.throws(() => makeGuestPost('suhan1996', fields))
  assert.throws(() => verifyGuestPost({ ...original, feedKey: 'private' }))
  assert.throws(() => verifyGuestPost({ ...original, post: { ...original.post, id: 1 } }))
  assert.throws(() => verifyGuestPost({ ...original, post: { ...original.post, title: 'Changed' } }))
  for (const url of [
    'https://localhost/friends-only',
    'https://192.168.1.1/private',
    'https://example.org/photo?access_token=example',
    'https://example.org/photo#access_token=example',
    'https://example.org/?%61pi_key=example',
    'https://example.org/zoo_feed_private',
  ])
    assert.throws(() => makeGuestPost(handle, { url }))
})
