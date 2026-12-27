import { test } from 'node:test'
import assert from 'node:assert/strict'
import { preview, previewText } from '../public/preview.js'

const post = {
  id: 7,
  at: 12345,
  author: { id: 'a_older', name: '海棠', species: 'frog', color: '#11aa22', level: 2 },
  url: 'https://news.example.org/stories/coral-reefs?edition=2#paragraph',
  title: 'A diver’s notebook',
  category: 'news',
  domain: 'wrong.example.org',
}
const response = (value, type = 'text/html', headers = {}) =>
  new Response(value, { headers: { 'Content-Type': type, ...headers } })

// Isolated fake browser. Never contacts the URL in a fixture, even if a test fails.
function browser(t, serve) {
  const calls = []
  const fetch = async (url, options) => {
    calls.push({ url, options })
    return serve(url, options)
  }
  t.mock.method(globalThis, 'fetch', fetch)
  globalThis.window = { fetch }
  t.after(() => {
    delete globalThis.window
  })
  return calls
}

test('a Node caller has no outbound preview path', async (t) => {
  const native = t.mock.method(globalThis, 'fetch', async () => response('no'))
  assert.equal((await preview(post)).source, 'link')
  assert.equal(native.mock.callCount(), 0)
})

test('offline cards use only the real hostname, title and path, with no network or AI', async (t) => {
  const calls = browser(t, () => response('unexpected'))
  let aiCalls = 0
  window.Summarizer = { availability: () => aiCalls++ }
  const opts = { loadMedia: false, language: 'zh' }
  const a = await preview(post, opts)
  assert.deepEqual(a, {
    title: post.title,
    domain: 'news.example.org',
    summary: '新闻 · news.example.org · coral reefs',
    kind: 'news',
    source: 'link',
  })
  assert.deepEqual(await preview(post, opts), a)
  const image = await preview(
    {
      ...post,
      title: 'images.example.org',
      url: 'https://images.example.org/%E7%8C%AB.jpg?access_token=private',
    },
    opts,
  )
  assert.equal(image.title, '猫')
  assert.equal(image.kind, 'image')
  assert.ok(!JSON.stringify(image).includes('private'))
  assert.equal((await preview({ ...post, url: 'https://video.example.org/a.webm' }, opts)).kind, 'video')
  assert.equal(aiCalls, 0)
  assert.equal(calls.length, 0)
})

test('non-public, credentialed and non-HTTPS destinations never request a preview', async (t) => {
  const calls = browser(t, () => response('unexpected'))
  for (const url of [
    'bad input',
    'http://example.org',
    'file:///test',
    'https://example.org:8443/',
    'https://user:password@example.org/',
    'https://127.0.0.1/',
    'https://[::1]/',
    'https://10.0.0.1/',
    'https://192.168.1.10/',
    'https://localhost/',
    'https://host.local/',
    'https://machine.internal/',
    'https://printer/',
    'https://example.org/?access_token=private',
  ])
    assert.equal((await preview({ ...post, url })).source, 'link')
  assert.equal(calls.length, 0)
})

test('public pages, photos and videos never cause a third-party request', async (t) => {
  const calls = browser(t, () => response('unexpected'))
  for (const ext of ['.html', '.png', '.webm', '.mp4']) {
    const card = await preview({ ...post, url: 'https://example.org/file' + ext }, { loadMedia: true })
    assert.equal(card.source, 'link')
    assert.equal(card.image, undefined)
  }
  assert.equal(calls.length, 0)
})

test('an already installed on-device summarizer can replace an excerpt, without downloading a model', async (t) => {
  const text = 'A coral reef is a living community of marine species. '.repeat(12)
  browser(t, () => response('<p>' + text + '</p>'))
  let created = 0,
    destroyed = 0
  window.Summarizer = {
    availability: async () => 'downloadable',
    create: async () => {
      created++
      return { summarize: async () => 'Reef inhabitants.', destroy: () => destroyed++ }
    },
  }
  assert.equal((await previewText(post, text)).source, 'excerpt')
  assert.equal(created, 0)
  window.Summarizer.availability = async () => 'available'
  const card = await previewText(post, text)
  assert.equal(card.source, 'ai')
  assert.equal(card.summary, 'Reef inhabitants.')
  assert.equal(created, 1)
  assert.equal(destroyed, 1)
})

test('pasted Chinese text ranks relevant sentences without submitting the excerpt or fetching the link', async (t) => {
  const calls = browser(t, () => response('unexpected'))
  const chinese = { ...post, title: '夜间的珊瑚礁观测' }
  const first = '潜水员在夜间对珊瑚礁进行连续观测。'
  const excerpt = [
    '关注我们。',
    '广告',
    '[00:01] 发言人1：' + first,
    first,
    '00:22 研究小组记录到 47 种珊瑚礁鱼类。',
    '相关推荐',
  ].join('\n')
  const card = await previewText(chinese, excerpt, { language: 'zh' })
  assert.equal(card.source, 'excerpt')
  assert.equal(card.summary, first + ' 研究小组记录到 47 种珊瑚礁鱼类。')
  assert.deepEqual(await previewText(chinese, excerpt, { language: 'zh' }), card)
  assert.equal(card.domain, 'news.example.org')
  assert.equal(calls.length, 0)
  await assert.rejects(() => previewText(post, '   ', { language: 'zh' }), /粘贴/)
})

test('English transcript fallback keeps source order, avoids duplicates and skips time codes and boilerplate', async (t) => {
  const calls = browser(t, () => response('unexpected'))
  const transcript = `WEBVTT
    1
    00:00:03.000 --> 00:00:07.000
    [00:04] Speaker 1: Divers installed ten cameras on the reef.
    [00:07] Speaker 1: Divers installed ten cameras on the reef.
    00:10  Cameras documented reef fish after dark.
    00:15  Divers identified 47 species of reef fish.
    Subscribe to our newsletter!`
  const card = await previewText({ ...post, title: 'Reef fish after dark' }, transcript)
  assert.equal(card.source, 'excerpt')
  assert.equal(
    card.summary,
    'Divers installed ten cameras on the reef. Cameras documented reef fish after dark. Divers identified 47 species of reef fish.',
  )
  assert.equal(calls.length, 0)
})

test('pasted text is capped before optional inference and model failures fall back to a bounded local excerpt', async (t) => {
  const calls = browser(t, () => response('unexpected'))
  const excerpt = 'The island protects coral reefs. '.repeat(200) + 'AFTER_LIMIT'
  let input = ''
  window.Summarizer = {
    availability: async () => 'available',
    create: async () => ({
      summarize: async (s) => {
        input = s
        return 'Coral conservation.'
      },
      destroy() {},
    }),
  }
  const ai = await previewText(post, excerpt)
  assert.equal(ai.source, 'ai')
  assert.equal(ai.summary, 'Coral conservation.')
  assert.ok(input.length <= 6000 && input.length >= 5000)
  assert.doesNotMatch(input, /AFTER_LIMIT|example.org/)
  window.Summarizer.create = async () => {
    throw Error('no language support')
  }
  const fallback = await previewText(post, excerpt)
  assert.equal(fallback.source, 'excerpt')
  assert.ok(fallback.summary.length <= 180)
  assert.doesNotMatch(fallback.summary, /AFTER_LIMIT/)
  assert.equal(calls.length, 0)
})
