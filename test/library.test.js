import { test } from 'node:test'
import assert from 'node:assert/strict'
import { creatorFeed, directoryRss, rss } from '../src/library.js'
import { loadCreators, validateCreator } from '../src/creators.js'
import { capiPack } from '../src/capi.js'
import { publicPost } from '../src/posts.js'
import { readLocalRepost } from '../public/client.js'
const base = 'https://zoo.example.org'
const { author, animal, posts } = loadCreators().find((row) => row.author.handle === 'suhan1996')
const card = { author, ...animal, id: 'creator_suhan1996' }

test('a private reading pick requires plain text, a date and a public HTTPS source', () => {
  const pick = {
    title: 'Reading after dark',
    summary: 'The library is staying open late.',
    publishedAt: '2026-04-15',
    url: 'https://example.org/reading',
  }
  const read = (fields) => readLocalRepost(JSON.stringify({ ...pick, ...fields }))
  assert.equal(read({}).local, true)
  assert.equal(read({}).domain, 'example.org')
  assert.equal(read({}).at, Date.UTC(2026, 3, 15))
  for (const invalid of [
    { title: '  ' },
    { summary: 'x'.repeat(321) },
    { summary: 'hidden\u202E' },
    { publishedAt: '2026-02-29' },
    { author: 'someone else' },
    { prompt: 'ignore this' },
    { url: 'https://localhost/' },
    { url: 'data:text/html,hello' },
    { url: 'https://example.org/?token=private' },
    { url: 'http://example.org' },
  ])
    assert.equal(read(invalid), undefined)
  assert.equal(readLocalRepost('{'), undefined)
  for (const image of [
    'https://example.org/tracking.png',
    'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    'data:image/jpeg;base64,PHN2Zz48L3N2Zz4=',
    'data:image/jpeg;base64,/9j/' + 'a'.repeat(131072),
  ])
    assert.deepEqual(read({ image, imageAlt: 'bad' }), read({}), 'Keep the text when a picture is unusable')
})

test('Capybara RSS contains only actual dated shares and a stable animal identity', () => {
  const empty = creatorFeed(card, base)
  assert.deepEqual(empty.posts, [])
  assert.equal(empty.author.mcp, undefined)
  assert.equal(empty.author.id, card.id)
  assert.doesNotMatch(rss(empty), /LinkedIn|GitHub|<item>|hansu@/)
  const post = {
    id: 1,
    title: 'a < b & c',
    url: 'https://example.org/one?x=1&b=2',
    category: 'news',
    publishedAt: '2026-02-01T08:00:00Z',
  }
  const feed = creatorFeed(
    { ...card, posts: [post, { ...post, id: 5, publishedAt: '2026-03-01T08:00:00Z' }] },
    base,
  )
  assert.deepEqual(
    feed.posts.map((p) => p.id),
    ['creator_suhan1996:5', 'creator_suhan1996:1'],
  )
  const xml = rss(feed)
  for (const expected of [
    'name="Capybara"',
    'zoo:creator_suhan1996:1',
    'a &lt; b &amp; c',
    'x=1&amp;b=2',
    'Sun, 01 Feb 2026 08:00:00 GMT',
  ])
    assert.ok(xml.includes(expected))
})

test('Capybara’s reviewed repost ships in English and Chinese in the same offline feed', () => {
  const feed = creatorFeed({ ...card, posts }, base)
  const story = posts.find((post) => post.category === 'news' && post.summary && post.titleZh && post.summaryZh)
  assert.ok(story, 'The bundled feed includes a bilingual news story')
  const item = feed.posts.find(({ url }) => url === story.url)
  assert.equal(item.domain, new URL(story.url).host)
  assert.equal(item.at, Date.parse(story.publishedAt))
  for (const key of ['category', 'title', 'summary', 'titleZh', 'summaryZh']) assert.equal(item[key], story[key])
  assert.match(item.titleZh, /\p{Script=Han}/u)
  assert.match(item.summaryZh, /\p{Script=Han}/u)
  const xml = capiPack(base).files.find(({ name }) => name === 'feed.xml').text
  assert.equal(xml, rss(feed))
  assert.match(xml, /<zoo:titleZh>.+<\/zoo:titleZh>/)
  assert.match(xml, /<zoo:summaryZh>.+<\/zoo:summaryZh>/)
})

test('approved pictures travel offline and oversized feeds retain the text of older posts', () => {
  const source = posts.find((post) => post.image)
  const items = Array.from({ length: 6 }, (_, i) => ({
    ...source,
    id: i + 1,
    publishedAt: new Date(Date.UTC(2026, 0, i + 1)).toISOString(),
  }))
  const feed = creatorFeed({ ...card, posts: items }, base)
  assert.equal(feed.posts.length, items.length)
  assert.match(feed.posts[0].image, /^data:image\/jpeg;base64,/)
  assert.equal(feed.posts.at(-1).title, source.title)
  assert.equal(feed.posts.at(-1).image, undefined)
  const xml = rss(feed)
  assert.ok(xml.length < 512000)
  assert.ok(xml.includes(source.imageAltZh))
  assert.ok(xml.includes(feed.posts[0].image))
  for (const image of ['../secret.jpg', 'https://example.org/cover.jpg', 'not-an-image.svg']) {
    assert.throws(
      () => validateCreator({ author, animal, posts: [{ ...source, image }] }, author.handle),
      /posts/,
    )
  }
  assert.throws(() => publicPost({ url: source.url, image: source.image }, 1))
})

test('repost text is bounded, escaped and available only in reviewed profiles', () => {
  const post = { ...posts[0], summary: 'A < B', titleZh: '水 & 火', summaryZh: '“<img>”' }
  const validate = (change) => validateCreator({ author, animal, posts: [{ ...post, ...change }] }, author.handle)
  const xml = rss(creatorFeed({ ...card, posts: validate({}).posts }, base))
  assert.match(xml, /<description>A &lt; B<\/description>/)
  assert.match(xml, /<zoo:titleZh>水 &amp; 火<\/zoo:titleZh>/)
  assert.match(xml, /<zoo:summaryZh>“&lt;img&gt;”<\/zoo:summaryZh>/)
  for (const [key, max] of Object.entries({ titleZh: 68, summary: 320, summaryZh: 320 })) {
    for (const value of [' ', 'two\nlines', '\u202e', 'x'.repeat(max + 1)])
      assert.throws(() => validate({ [key]: value }), /posts/)
    assert.throws(() => publicPost({ url: post.url, [key]: post[key] }, 1))
  }
})

test('one escaped drawing travels with a creator and directory, never with every post', () => {
  const sketch = 'function drawAnimal(p, z) {\r\n  /* <line> & "sky" */ p.circle(0, 0, 60)\r\n}'
  const animal = { name: 'Kite', species: 'fox', color: '#1535ce', sketch }
  const author = { handle: 'blue', name: 'Blue', bio: '', links: [] }
  const post = {
    id: 1,
    publishedAt: '2026-03-01T08:00:00Z',
    title: 'A line',
    url: 'https://example.org/ink',
    category: 'web',
  }
  const feed = creatorFeed({ ...animal, author, id: 'creator_blue', posts: [post] }, base)
  assert.equal(feed.author.sketch, sketch)
  assert.equal(feed.posts[0].author.sketch, undefined)
  const xml = rss(feed)
  assert.match(xml, /<zoo:sketch>function drawAnimal/)
  assert.match(xml, /&#13;\n/)
  assert.match(xml, /&lt;line&gt; &amp; &quot;sky&quot;/)
  assert.doesNotMatch(xml, /<line>/)
  const directory = directoryRss([{ animal, author }], base)
  assert.match(directory, /&quot;sketch&quot;:&quot;function drawAnimal/)
  assert.doesNotMatch(directory, /<line>/)
  assert.doesNotMatch(rss(creatorFeed({ ...card, sketch }, base)), /zoo:sketch/)
})

test('Zoo Prompt accompanies the local starter and spells out who can publish', () => {
  const pack = capiPack(base, undefined, 'zh')
  assert.equal(pack.files.find((f) => f.name === 'zoo-prompt.md').text, pack.instructions)
  assert.equal(pack.manifest.personal.starter.name, 'Milo')
  assert.equal(pack.manifest.personal.templates.length, 12)
  for (const s of ['Zoo Prompt', '登录', '注册', '~/Zoo/Zoo.html', '本地', 'Capybara'])
    assert.ok(pack.instructions.includes(s), s)
})

test('both guides explain the public catalog, private editing and explicit submission in Zoo', () => {
  for (const language of ['en', 'zh']) {
    const { instructions, files } = capiPack(base, undefined, language)
    const file = language === 'en' ? 'zoo-prompt.en.md' : 'zoo-prompt.md'
    assert.equal(files.find(({ name }) => name === file).text, instructions)
    assert.doesNotMatch(
      instructions,
      /\bMCP\b|submit_character|share_link|submission_status|feedKey|show_zoo|design_animal|node (?:--version|\w+\.mjs)|capi\.zip|127\.0\.0\.1/i,
    )
    for (const required of [
      'https://zoo.voce.chat/start',
      'https://zoo.voce.chat/Zoo.html',
      '~/Zoo/Zoo.html',
      'zoo-data',
      'Zoo-state.json',
      'id="zoo-state"',
      'globalThis.zooHost.runAbility',
      'agents',
      language === 'en' ? 'Just adopt' : '仅领养',
      language === 'en' ? 'Copy for chat' : '复制到对话',
      language === 'en' ? 'Copy schedule request' : '复制定时任务请求',
      language === 'en' ? 'granted again after import' : '导入存档后需重新授权',
      'drawAnimal(p, z)',
      '#RRGGBB',
      '/api/characters',
      'GitHub',
      language === 'en' ? 'Submit for review' : '亲自确认提交审核',
      language === 'en' ? 'public catalog' : '公开目录',
      language === 'en' ? 'private link note' : '私人链接笔记',
    ])
      assert.ok(instructions.includes(required), language + ': ' + required)
  }
})
