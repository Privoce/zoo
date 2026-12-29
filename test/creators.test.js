import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { loadCreators, validateCreator } from '../src/creators.js'
import { creatorFeed, rss } from '../src/library.js'

function profile(handle = 'zoo-1') {
  return {
    author: {
      handle,
      name: '小七',
      bio: '互动艺术家',
      links: [{ title: '作品集', url: 'https://example.org/work#p5' }],
    },
    animal: { name: '小七·7', species: 'axolotl', color: '#ef7bb3' },
  }
}

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'zoo-creators-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('founder profile loads from the module directory and animal files sort by handle', (t) => {
  const founder = loadCreators().find((row) => row.author.handle === 'suhan1996')
  assert.equal(founder.author.name, 'Han Su')
  assert.equal(founder.animal.name, 'Capybara')
  assert.equal(founder.animal.species, 'capybara')
  const dir = fixture(t)
  writeFileSync(join(dir, 'README.md'), 'ignored')
  for (const name of ['zoo-1', 'cat']) writeFileSync(join(dir, name + '.json'), JSON.stringify(profile(name)))
  assert.deepEqual(loadCreators(dir), [profile('cat'), profile()])
})

test('filename matches the handle and every level rejects unknown fields', () => {
  const record = profile()
  assert.deepEqual(validateCreator(record, 'zoo-1'), record)
  assert.throws(() => validateCreator(record, 'Zoo-1'), /author.handle/)
  for (const handle of ['', '-bad', 'bad-', 'a--b', '@zoo', 'a_b', 'a'.repeat(40), '../file'])
    assert.throws(() => validateCreator(profile(handle), handle))
  for (const node of [(v) => v, (v) => v.animal, (v) => v.author, (v) => v.author.links[0]]) {
    const card = profile()
    node(card).token = 'secret'
    assert.throws(
      () => validateCreator(card, 'zoo-1'),
      (error) => !error.message.includes('secret'),
    )
  }
})

test('reviewed abilities reach the public feed without any grants, task IDs or private records', () => {
  const ability = {
    trigger: 'manual',
    prompt: 'Find an example of interactive art.',
    line: 'Try a line drawing.',
    personality: 'Curious',
    capability: 'Art & research',
    permissions: ['web_search', 'schedule'],
  }
  const validate = (patch) => validateCreator({ ...profile(), ability: { ...ability, ...patch } }, 'zoo-1')
  const card = validate()
  const feed = creatorFeed({ ...card.animal, author: card.author, id: 'creator_zoo-1', ability: card.ability })
  assert.deepEqual(feed.ability, ability)
  assert.match(rss(feed), /<zoo:ability>.*Art &amp; research.*<\/zoo:ability>/)
  for (const patch of [
    { allowHost: true },
    { memory: 'private' },
    { schedule: 'private-task' },
    { trigger: 'background' },
    { permissions: ['unknown'] },
    { permissions: ['web_search', 'web_search'] },
    { capability: 'a'.repeat(121) },
  ])
    assert.throws(() => validate(patch), /ability/)
})

test('artist source must fit the UTF-8 budget and the bounded drawing API', () => {
  const sketch = 'function drawAnimal(p, z) { p.fill(z.color); p.circle(0, 0, 60) }'
  const check = (source, handle = 'zoo-1') => {
    const record = profile(handle)
    record.animal.sketch = source
    return validateCreator(record, handle)
  }
  assert.equal(check(sketch).animal.sketch, sketch)
  const limit = sketch.padEnd(8192)
  assert.equal(check(limit).animal.sketch, limit)
  for (const source of [
    '',
    null,
    { source: sketch },
    limit + ' ',
    sketch + '//' + '雾'.repeat(2800),
    sketch + '//\u0000',
    sketch + '//\ud800',
    'function drawAnimal(p, z) { window.open("secret") }',
    'function drawAnimal(p, z) { p.createCanvas(1, 1) }',
  ]) {
    assert.throws(
      () => check(source),
      (e) => e.message.includes('animal.sketch') && !e.message.includes('secret'),
    )
  }
  assert.throws(() => check(sketch, 'suhan1996'), /animal.sketch/)
})

test('strict HTTPS and public field boundaries', () => {
  const check = (author = {}, animal = {}) => {
    const record = profile()
    Object.assign(record.author, author)
    Object.assign(record.animal, animal)
    return validateCreator(record, 'zoo-1')
  }
  const link = profile().author.links[0]
  check({ bio: '', links: [], email: 'creator+zoo@example.org' })
  for (const email of [
    'bad',
    'mailto:hello@example.org',
    'a@example.org?bcc=extra@example.org',
    'hey\n@example.org',
    'a@example.org\r\ncc:other@example.org',
  ])
    assert.throws(() => check({ email }), /author.email/)
  check({ name: 'A'.repeat(36), bio: '字'.repeat(140), links: Array(5).fill(link) }, { name: '狐'.repeat(12) })
  for (const value of [
    { name: ' ' },
    { name: 'A'.repeat(37) },
    { bio: 'A'.repeat(141) },
    { bio: 'foo\nbar' },
    { links: Array(6).fill(link) },
    { links: [{ ...link, title: 'a'.repeat(37) }] },
  ])
    assert.throws(() => check(value))
  for (const url of [
    'http://example.org',
    'javascript:alert(1)',
    '//example.org',
    'https://alice:secret@example.org',
    'https://ex\tample.org',
    'https:///missing',
    'https://example.org/' + 'a'.repeat(2048),
  ])
    assert.throws(() => check({ links: [{ ...link, url }] }))
  for (const animal of [
    { name: '<cat>' },
    { name: 'Ｃａｐｉ' },
    { name: 'a'.repeat(13) },
    { species: 'unregistered' },
    { color: '#abc' },
  ])
    assert.throws(() => check({}, animal))
})

test('invalid JSON and links to files outside the animal directory fail closed', (t) => {
  const dir = fixture(t)
  const filename = join(dir, 'cat.json')
  writeFileSync(filename, '{')
  assert.throws(() => loadCreators(dir), /cat.json/)
  rmSync(filename)
  symlinkSync('missing-file', filename)
  assert.throws(() => loadCreators(dir), /普通文件/)
})

test('reviewed creator posts are optional and strictly validated separately from contact links', (t) => {
  const post = {
    id: 1,
    publishedAt: '2026-01-24T17:29:00+08:00',
    title: 'A public story',
    category: 'news',
    url: 'http://example.org/article',
  }
  const validate = (posts) => validateCreator({ ...profile(), posts }, 'zoo-1')
  assert.deepEqual(validate([]).posts, [])
  const posts = Array.from({ length: 60 }, (_, i) => ({ ...post, id: i + 1 }))
  assert.deepEqual(validate(posts).posts, posts)
  assert.throws(() => validate([...posts, { ...post, id: 61 }]), /posts/)
  assert.throws(() => validate([post, { ...post, title: 'Repeated id' }]), /posts/)
  for (const value of [
    { id: 0 },
    { id: 1.1 },
    { id: Number.MAX_SAFE_INTEGER + 1 },
    { id: '1' },
    { eventId: 'ignored' },
    { publishedAt: undefined },
    { publishedAt: '2026-02-30T00:00:00Z' },
    { publishedAt: '2026-04-01T00:00:00' },
    { category: 'text' },
    { title: '' },
    { title: 'x'.repeat(69) },
    { title: 'a\nb' },
  ])
    assert.throws(() => validate([{ ...post, ...value }]), /posts/)
  for (const url of [
    'ftp://example.org/file',
    'https://me:pw@example.org/',
    'https://user@example.org/',
    'http://localhost/private',
    'http://127.0.0.1/',
    'https://[::1]/',
    'https://[::ffff:10.0.0.1]/',
    'https://192.168.1.2/',
    'https://example.org/\nunsafe',
  ])
    assert.throws(() => validate([{ ...post, url }]), /posts/)
  const dir = fixture(t)
  writeFileSync(join(dir, 'zoo-1.json'), JSON.stringify({ ...profile(), posts: [post] }))
  assert.deepEqual(loadCreators(dir), [{ ...profile(), posts: [post] }])
})
