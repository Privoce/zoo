import { test } from 'node:test'
import assert from 'node:assert/strict'
import { creatorFeed, rss } from '../src/library.js'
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
test('Zoo Prompt accompanies the local starter and spells out who can publish', () => {
  const pack = capiPack(base)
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
    'Pull Request',
    'github.com/Privoce/zoo',
    'mine.js',
    'Capybara',
  ])
    assert.ok(pack.instructions.includes(s))
})
