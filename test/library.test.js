import { test } from 'node:test'
import assert from 'node:assert/strict'
import { creatorFeed, directoryRss, rss } from '../src/library.js'
import { loadCreators } from '../src/creators.js'
import { capiPack } from '../src/capi.js'
const base = 'https://zoo.example.org'
const { author, animal } = loadCreators().find((row) => row.author.handle === 'suhan1996')
const card = { author, ...animal, id: 'creator_suhan1996' }

test('Capybara RSS contains only actual dated shares and a stable animal identity', () => {
  const empty = creatorFeed(card, base)
  assert.deepEqual(empty.posts, [])
  assert.equal(empty.author.mcp, base + '/mcp/capi')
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
  for (const s of [
    'Zoo Prompt',
    '登录',
    '注册',
    'node run.mjs',
    '本地',
    'RSS',
    'submit_character',
    'share_link',
    'mine.js',
    'Capybara',
  ])
    assert.ok(pack.instructions.includes(s))
})

test('both packaged guides route publication through Zoo alone', () => {
  for (const language of ['en', 'zh']) {
    const { instructions } = capiPack(base, undefined, language)
    assert.doesNotMatch(instructions, /pull request|\bPRs?\b|reviewUrl|\/pulls?\b/i)
    const publishing = instructions.slice(
      instructions.indexOf('## ' + (language === 'en' ? 'Publish' : '在对话里发布')),
    )
    assert.match(publishing, /https:\/\/zoo\.voce\.chat\/mcp/)
    assert.match(publishing, /confirmPublic=false/)
    assert.match(publishing, /submission_status/)
    assert.match(publishing, /feedKey/)
    assert.doesNotMatch(publishing, /github|animals\//i)
  }
})
