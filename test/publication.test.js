import { test } from 'node:test'
import assert from 'node:assert/strict'
import { socialPages } from '../public/social.js'
import { validateCreator } from '../src/creators.js'

const ability = { trigger: 'arrival', prompt: 'Say hello on open', line: 'A local-only phrase' }

// Exercise the actual canvas form callbacks without a browser or external navigation.
function form(page) {
  const me = { pet: { name: 'Nori', species: 'cat', color: '#484bf4' }, ability }
  const s = { page, data: {}, me, library: { animals: [] } }
  function paint() {
    const actions = new Map()
    const labels = []
    const text = (value) => labels.push(value)
    socialPages({
      s,
      theme: {},
      ui: {},
      L: (en) => en,
      input: (key, title, value, change) => actions.set(title, change),
      button: (title, press) => actions.set(title, press),
      block: text,
      caption: text,
      preview() {},
      gap() {},
      open(page, data) {
        Object.assign(s, { page, data })
      },
    })
    return { actions, labels }
  }
  return {
    s,
    paint,
    use(label, value) {
      const fn = paint().actions.get(label)
      assert.ok(fn, 'Expected control ' + label)
      return fn(value)
    },
  }
}

test('a saved local ability stays private until explicitly included and previewed', async () => {
  const { s, paint, use } = form('submit')
  use('GitHub username', 'nori-art')
  await use('Review')
  assert.equal(s.page, 'review')
  assert.equal(Object.hasOwn(s.data.record, 'ability'), false)
  assert.doesNotMatch(s.data.json, /local-only/)
  assert.ok(!paint().labels.includes(ability.line))
  use('Edit')
  use('Include local ability')
  await use('Review')
  assert.deepEqual(s.data.record.ability, ability)
  assert.deepEqual(JSON.parse(new URL(s.data.path).searchParams.get('value')).ability, ability)
  const { labels } = paint()
  for (const value of ['Open Zoo', ability.prompt, ability.line]) assert.ok(labels.includes(value))
  use('Edit')
  use('GitHub username', 'second-artist')
  await use('Review')
  assert.equal(Object.hasOwn(s.data.record, 'ability'), false)
})

test('first share and public profile survive review and edits in a single draft', async () => {
  const { s, paint, use } = form('publish')
  use('GitHub username', 'nori-art')
  use('URL', 'https://example.org/essay')
  use('Title', 'Reading')
  await use('Review')
  assert.equal(s.data.record.author.name, 'nori-art')
  use('Edit')
  use('Add public profile')
  use('Display name', 'Nori Studio')
  use('Public email · optional', 'nori@example.org')
  use('Link label 1', 'Portfolio')
  use('URL 1', 'https://example.org/portfolio')
  await use('Review')
  const card = validateCreator(s.data.record, 'nori-art')
  assert.equal(card.posts.length, 1)
  assert.equal(card.posts[0].url, 'https://example.org/essay')
  assert.equal(card.author.name, 'Nori Studio')
  assert.equal(card.author.links[0].url, 'https://example.org/portfolio')
  assert.equal(card.ability, undefined)
  assert.ok(paint().labels.includes('nori@example.org'))
  use('Edit')
  use('Title', 'Another title')
  await use('Review')
  assert.deepEqual(s.data.record.author, card.author)
  assert.equal(s.data.record.posts[0].title, 'Another title')
  use('Edit')
  use('GitHub username', 'second-artist')
  await use('Review')
  assert.equal(s.data.record.author.name, 'second-artist')
  assert.equal(s.data.record.author.email, undefined)
  assert.equal(s.data.record.author.links[0].url, 'https://github.com/second-artist')
})

test('a long draft uses a separate JSON copy action', async () => {
  const { s, use, paint } = form('publish')
  use('GitHub username', 'nori-art')
  const url = 'https://example.org/' + 'a'.repeat(1700)
  use('URL', url)
  await use('Review')
  assert.ok(paint().actions.has('Copy JSON'))
  assert.equal(s.data.path, 'https://github.com/Privoce/zoo/new/main/animals?filename=nori-art.json')
  assert.equal(JSON.parse(s.data.json).posts[0].url, url)
})

test('publishing an original drawing includes only its source and public appearance, with a disclosure', async () => {
  const sketch = 'function drawAnimal(p, z) { p.fill(z.color); p.circle(0, 0, 60) }'
  for (const page of ['submit', 'publish']) {
    const { s, use, paint } = form(page)
    const source = page === 'submit' ? sketch : sketch.padEnd(2800)
    Object.assign(s.me.pet, { sketch: source, id: 'mine', privateNote: 'local only' })
    use('GitHub username', 'nori-art')
    if (page === 'publish') use('URL', 'https://example.org/study')
    await use('Review')
    const { animal } = validateCreator(JSON.parse(s.data.json), 'nori-art')
    assert.deepEqual(animal, { name: 'Nori', species: 'cat', color: '#484bf4', sketch: source })
    assert.ok(paint().labels.includes('The p5 sketch code will be public on GitHub.'))
    assert.doesNotMatch(s.data.json, /local only|local-only/)
    if (page === 'submit') {
      assert.equal(JSON.parse(new URL(s.data.path).searchParams.get('value')).animal.sketch, source)
    } else {
      assert.ok(paint().actions.has('Copy JSON'))
      assert.equal(new URL(s.data.path).searchParams.has('value'), false)
    }
  }
})

test('local addresses and credential-bearing links stay out of both kinds of public drafts', async () => {
  for (const url of [
    'https://localhost/friends-only',
    'https://192.168.1.1/private',
    'https://example.org/photo?access_token=example',
    'https://example.org/photo#access_token=example',
    'https://example.org/?%61pi_key=example',
  ]) {
    for (const page of ['publish', 'submit']) {
      const { s, use } = form(page)
      use('GitHub username', 'nori-art')
      use(page === 'publish' ? 'URL' : 'URL 1', url)
      await assert.rejects(use('Review'), /public/)
      assert.equal(s.page, page)
    }
  }
})
