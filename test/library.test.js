import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createGame } from '../src/game.js'
import { creatorFeed, rss, template } from '../src/library.js'
import { loadCreators } from '../src/creators.js'

const base = 'https://zoo.example.org'
const day = 86_400_000

function fixture(t) {
  let now = Date.UTC(2026, 0, 1)
  const game = createGame(
    ':memory:',
    base,
    () => {},
    () => now,
  )
  t.after(() => game.close())
  function player() {
    const { id } = game.register()
    game.forUser(id).createAnimal({ name: '风', species: 'cat', color: '#00aaff' })
    game.forUser(id).subscribe({ target: 'creator_suhan1996', mode: 'off' })
    return { id, ...game.forUser(id) }
  }
  return {
    game,
    player,
    advance: (ms) => {
      now += ms
    },
  }
}

const record = (reader, target) => reader.library().animals.find((animal) => animal.id === target.id)
const subscription = (reader, target, mode) => reader.subscribe({ target: target.id, mode })
const link = { url: 'https://example.org/one.jpg?x=1&y=2', title: '〈图〉 <b> & "1" \'2\'' }

test('Public catalogue, JSON and RSS contain only public data and escaped content', (t) => {
  const { game, player } = fixture(t)
  const author = player()
  const recipient = player()
  const ability = { trigger: 'arrival', prompt: 'private prompt', line: 'private line' }
  author.setAbility(ability)
  author.credential({ scope: 'mcp' })
  for (const p of [author, recipient]) {
    p.space({ joined: true })
    p.move({ code: 'plaza', x: 0.5, y: 0.5 })
  }
  author.talk({ code: 'plaza', action: 'agree', target: recipient.id })
  recipient.talk({ code: 'plaza', action: 'agree', target: author.id })
  author.talk({ code: 'plaza', action: 'send', target: recipient.id, text: 'private message' })
  assert.deepEqual(game.catalog(), [])
  assert.throws(() => game.feed(author.id), { status: 404 })

  const post = author.publish(link)
  const feed = game.feed(author.id)
  assert.deepEqual(game.catalog(), [feed.author])
  assert.equal(feed.author.mcp, base + '/mcp/' + author.id)
  assert.equal(feed.author.feed, base + '/feed/' + author.id + '.xml')
  assert.equal(feed.author.json, base + '/feed/' + author.id + '.json')
  assert.equal(feed.posts.length, 1)
  assert.equal(feed.posts[0].category, 'image')
  assert.equal(feed.posts[0].title, link.title)
  assert.equal(feed.posts[0].url, link.url)
  const xml = rss(feed)
  assert.ok(xml.includes('zoo:' + author.id + ':' + post.id))
  assert.ok(xml.includes('<title>〈图〉 &lt;b&gt; &amp; &quot;1&quot; &apos;2&apos;</title>'))
  assert.ok(xml.includes('<link>https://example.org/one.jpg?x=1&amp;y=2</link>'))
  assert.ok(xml.includes('<pubDate>Thu, 01 Jan 2026 00:00:00 GMT</pubDate>'))
  assert.doesNotMatch(JSON.stringify(feed) + xml, /private|prompt|inviteCode|grantId|zoo_mcp_|zoo_web_/)
  assert.throws(() => recipient.unpublish({ post: post.id }), { status: 404 })
  author.unpublish({ post: post.id })
  assert.deepEqual(game.feed(author.id).posts, [])
})

test('Publication is scoped per author and retries do not republish removed or hidden posts', (t) => {
  const { game, player, advance } = fixture(t)
  const author = player()
  const other = player()
  const args = { ...link, eventId: 'release-1' }
  const result = author.publish(args)
  assert.deepEqual(author.publish(args), { ...result, duplicate: true })
  assert.equal(game.feed(author.id).posts.length, 1)
  assert.throws(() => author.publish({ ...args, category: 'web' }), { status: 409 })
  assert.notEqual(other.publish(args).id, result.id)
  author.unpublish({ post: result.id })
  assert.equal(author.publish(args).duplicate, true)
  assert.equal(game.feed(author.id).posts.length, 0)
  author.listing({ listed: false })
  assert.equal(author.publish(args).duplicate, true)
  assert.throws(() => game.feed(author.id), { status: 404 })
  advance(7 * day + 1)
  assert.notEqual(author.publish(args).id, result.id)
})

test('Invalid posts fail closed. The feed shows the latest 60 and preserves explicit categories', (t) => {
  const { game, player } = fixture(t)
  const author = player()
  for (const args of [
    { url: 'file:///tmp' },
    { url: 'https://user:pass@example.org/' },
    { ...link, owner: 'other' },
    { ...link, title: 'x'.repeat(69) },
    { ...link, category: 'audio' },
    { ...link, eventId: 'not valid' },
  ])
    assert.throws(() => author.publish(args), { status: 400 })
  assert.throws(() => game.feed(author.id), { status: 404 })
  for (let i = 0; i < 60; i++) author.publish({ url: 'https://example.org/' + i + '.mp4' })
  author.publish({ ...link, category: 'news' })
  const posts = game.feed(author.id).posts
  assert.equal(posts.length, 60)
  assert.equal(posts[0].category, 'news')
  assert.equal(posts[1].category, 'video')
  assert.equal(posts.at(-1).url, 'https://example.org/1.mp4')
})

test('Subscriptions grant only the selected ability and content, with revision changes for fresh consent', (t) => {
  const { player } = fixture(t)
  const author = player()
  const reader = player()
  const ability = { trigger: 'post', prompt: 'new prompt', line: 'new line' }
  assert.equal(record(reader, author), undefined)
  assert.throws(() => subscription(reader, author, 'follow'), { status: 403 })
  assert.throws(() => subscription(reader, reader, 'adopt'), { status: 403 })
  assert.throws(() => reader.setAbility({ ...ability, owner: author.id }), { status: 400 })
  author.publish(link)
  assert.equal(record(reader, author).mode, 'off')
  assert.deepEqual(reader.library().posts, [])
  assert.throws(() => reader.ability(author.id), { status: 403 })
  subscription(reader, author, 'follow')
  const first = record(reader, author).revision
  assert.equal(reader.library().posts[0].url, link.url)
  assert.equal(reader.ability(author.id).custom, false)
  assert.equal(reader.ability(author.id).revision, first)
  author.setAbility(ability)
  const changed = record(reader, author).revision
  assert.deepEqual(reader.ability(author.id), { custom: true, ...ability, revision: changed })
  assert.deepEqual(author.ability(), { custom: true, ...ability })
  assert.notEqual(changed, first)
  assert.doesNotMatch(JSON.stringify(reader.library()), /new prompt|new line/)
  subscription(reader, author, 'off')
  assert.deepEqual(reader.library().posts, [])
  assert.throws(() => reader.ability(author.id), { status: 403 })
  subscription(reader, author, 'follow')
  assert.notEqual(record(reader, author).revision, changed)
  assert.equal(reader.ability(author.id).revision, record(reader, author).revision)
  author.setAbility({ reset: true })
  assert.equal(reader.ability(author.id).custom, false)
})

test('A retired creator leaves readers and adopted parks clean, without reviving old consent', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'zoo-retired-'))
  const path = join(dir, 'state.sqlite')
  const creator = {
    author: { handle: 'maker', name: 'Maker', bio: '', links: [] },
    animal: { name: 'Avo', species: 'axolotl', color: '#ef7bb3' },
  }
  const target = { id: 'creator_maker' }
  const start = (creators) => createGame(path, base, undefined, undefined, { creators })
  let game = start([creator])
  t.after(() => {
    game.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const { id } = game.register()
  const author = game.register()
  game.forUser(author.id).createAnimal({ name: '风', species: 'cat', color: '#00aaff' })
  game.forUser(author.id).listing({ listed: true })
  const reader = () => game.forUser(id)
  const inPark = () =>
    reader()
      .park()
      .animals.some((a) => a.id === target.id)
  subscription(reader(), target, 'adopt')
  subscription(reader(), author, 'follow')
  const grant = reader().ability(target.id).revision
  const keep = reader().ability(author.id).revision
  assert.equal(inPark(), true)
  game.close()
  game = start([])
  assert.equal(record(reader(), target), undefined)
  assert.equal(inPark(), false)
  assert.throws(() => reader().ability(target.id), { status: 403 })
  assert.throws(() => game.feed(target.id), { status: 404 })
  assert.equal(reader().ability(author.id).revision, keep)
  game.close()
  game = start([creator])
  assert.equal(record(reader(), target).mode, 'off')
  subscription(reader(), target, 'follow')
  assert.notEqual(reader().ability(target.id).revision, grant)
})

test('Adoption is private to the reader and tracks authorized changes across shared and private spaces', (t) => {
  const { player } = fixture(t)
  const reader = player()
  const author = player()
  const outsider = player()
  author.publish(link)
  const code = 'me'
  const inHome = () => reader.park().animals.filter((pet) => pet.id === author.id)
  subscription(reader, author, 'follow')
  assert.deepEqual(inHome(), [])
  subscription(reader, author, 'adopt')
  assert.equal(inHome()[0].kind, 'adopted')
  assert.equal(
    outsider.park({ code }).animals.some((p) => p.id === author.id),
    false,
  )
  author.updatePet({ name: '小云' })
  assert.equal(inHome()[0].name, '小云')
  assert.equal(inHome().length, 1)
  reader.space({ joined: true })
  author.space({ joined: true })
  assert.equal(reader.park({ code: 'plaza' }).animals.filter((a) => a.id === author.id).length, 1)
  assert.throws(() => outsider.park({ code: reader.id }), { status: 400 })
  assert.equal(inHome()[0].kind, 'adopted')
  subscription(reader, author, 'follow')
  assert.deepEqual(inHome(), [])
  assert.equal(reader.library().posts.length, 1)
})

test('Unlisting retracts feeds, reader entries, adopted copies and access to abilities', (t) => {
  const { game, player } = fixture(t)
  const author = player()
  const reader = player()
  author.publish(link)
  subscription(reader, author, 'adopt')
  author.listing({ listed: false })
  assert.deepEqual(game.catalog(), [])
  assert.throws(() => game.feed(author.id), { status: 404 })
  assert.equal(record(reader, author), undefined)
  assert.deepEqual(reader.library().posts, [])
  assert.equal(
    reader.park().animals.some((p) => p.id === author.id),
    false,
  )
  assert.throws(() => reader.ability(author.id), { status: 403 })
  assert.throws(() => subscription(reader, author, 'adopt'), { status: 403 })
  assert.equal(author.library().posts.length, 1)
  author.listing({ listed: true })
  assert.equal(record(reader, author).mode, 'off')
  assert.deepEqual(reader.library().posts, [])
})

test('Blocking removes grants in both directions and unblocking does not restore them', (t) => {
  const { player } = fixture(t)
  const a = player()
  const b = player()
  a.publish(link)
  b.publish(link)
  subscription(a, b, 'adopt')
  subscription(b, a, 'adopt')
  a.block({ target: b.id, blocked: true })
  for (const [me, other] of [
    [a, b],
    [b, a],
  ]) {
    assert.equal(record(me, other), undefined)
    assert.equal(
      me.park().animals.some((p) => p.id === other.id),
      false,
    )
    assert.throws(() => subscription(me, other, 'follow'), { status: 403 })
    assert.throws(() => me.ability(other.id), { status: 403 })
    assert.deepEqual(
      me.library().posts.map((p) => p.author.id),
      [me.id],
    )
  }
  a.block({ target: b.id, blocked: false })
  assert.equal(record(a, b).mode, 'off')
  assert.equal(record(b, a).mode, 'off')
})

test('The six adoption and 100 subscription limits also allow downgrades and replacement', (t) => {
  const { player } = fixture(t)
  const reader = player()
  const authors = Array.from({ length: 101 }, () => {
    const author = player()
    author.listing({ listed: true })
    return author
  })
  authors.slice(0, 100).forEach((a, i) => subscription(reader, a, i < 6 ? 'adopt' : 'follow'))
  assert.equal(reader.park().animals.filter((p) => p.kind === 'adopted').length, 6)
  assert.throws(() => subscription(reader, authors[6], 'adopt'), { status: 409 })
  assert.throws(() => subscription(reader, authors[100], 'follow'), { status: 409 })
  subscription(reader, authors[0], 'follow')
  subscription(reader, authors[1], 'off')
  subscription(reader, authors[100], 'adopt')
  subscription(reader, authors[6], 'adopt')
  assert.equal(reader.park().animals.filter((p) => p.kind === 'adopted').length, 6)
})

test('creator contact links never become posts and profiles without posts have empty RSS', () => {
  const { author, animal } = loadCreators().find((card) => card.author.handle === 'suhan1996')
  const card = { ...animal, author, id: 'creator_suhan1996' }
  const feed = creatorFeed(card, base)
  assert.equal(feed.author.author.name, 'Han Su')
  assert.deepEqual(feed.author.author.links, author.links)
  assert.ok(feed.author.author.email)
  assert.equal(feed.author.name, 'Capi')
  assert.equal(feed.author.mcp, base + '/mcp/capi')
  assert.deepEqual(feed.posts, [])
  assert.deepEqual(creatorFeed({ ...card, posts: [] }, base), feed)
  assert.equal(template(card).trigger, 'idle')
  assert.doesNotMatch(rss(feed), /<item>|<pubDate>|LinkedIn|github\.com/)
})

test('reviewed creator shares keep their own dates and IDs across feed, RSS and reader order changes', (t) => {
  const { author, animal } = loadCreators().find((card) => card.author.handle === 'suhan1996')
  const old = {
    id: 10,
    publishedAt: '2026-01-02T05:00:00+08:00',
    url: 'https://example.org/old',
    title: 'Old',
    category: 'web',
  }
  const latest = {
    id: 2,
    publishedAt: '2026-01-01T22:00:00Z',
    url: 'https://example.org/new?a=1&b=2',
    title: 'New & <now>',
    category: 'news',
  }
  const posts = [old, latest]
  const reviewed = { author, animal, posts }
  const second = {
    author: { handle: 'other', name: 'Another', links: [], bio: '' },
    animal: { name: '云', species: 'cat', color: '#00aaff' },
    posts: [old],
  }
  const game = createGame(':memory:', base, undefined, Date.now, { creators: [second, reviewed] })
  t.after(() => game.close())
  const reader = game.forUser(game.register().id)
  const id = 'creator_suhan1996'
  const feed = game.feed(id)
  assert.equal(feed.author.mcp, base + '/mcp/capi')
  assert.equal(game.feed('creator_other').author.mcp, null)
  assert.deepEqual(feed, creatorFeed({ ...animal, id, author, posts: [latest, old] }, base))
  assert.deepEqual(posts, [old, latest])
  assert.deepEqual(
    feed.posts.map((p) => p.id),
    [id + ':2', id + ':10'],
  )
  assert.equal(feed.posts[0].domain, 'example.org')
  assert.equal(feed.posts[0].at, Date.parse(latest.publishedAt))
  assert.equal(feed.posts[0].category, 'news')
  assert.deepEqual(reader.library().posts, feed.posts)
  assert.equal(reader.library().animals.find((a) => a.id === id).posts, undefined)
  const xml = rss(feed)
  assert.ok(xml.includes('<guid isPermaLink="false">zoo:creator_suhan1996:2</guid>'))
  assert.ok(xml.includes('<pubDate>Thu, 01 Jan 2026 22:00:00 GMT</pubDate>'))
  assert.ok(xml.includes('<title>New &amp; &lt;now&gt;</title>'))
  assert.ok(xml.includes('<link>https://example.org/new?a=1&amp;b=2</link>'))
  assert.ok(xml.indexOf('new?a=1') < xml.indexOf('old</link>'))
  reader.subscribe({ target: 'creator_other', mode: 'follow' })
  reader.createAnimal({ name: '豆', species: 'frog', color: '#228844' })
  reader.publish({ url: 'https://example.org/mine' })
  const ids = reader.library().posts.map((p) => p.id)
  assert.equal(new Set(ids).size, 4)
  assert.ok(ids.includes('creator_other:10') && ids.includes('creator_suhan1996:10'))
  reader.subscribe({ target: id, mode: 'off' })
  assert.ok(reader.library().posts.every((p) => p.author.id !== id))
})
