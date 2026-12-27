import { test } from 'node:test'
import assert from 'node:assert/strict'
import { publicationPrompt } from '../public/design.js'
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

test('the website explains each action and only copies a prompt after a click', async () => {
  for (const page of ['publish', 'share']) {
    const copied = []
    const labels = []
    const actions = new Map()
    socialPages({
      s: { page, data: {}, me: { pet } },
      theme: {},
      ui: {},
      L: en,
      button: (name, callback) => actions.set(name, callback),
      block: (text) => labels.push(text),
      gap() {},
      clipboard: (text) => copied.push(text),
    })
    assert.deepEqual([...actions.keys()], ['Copy prompt'])
    assert.deepEqual(copied, [])
    assert.match(labels.join(' '), /chat/i)
    await actions.get('Copy prompt')()
    assert.deepEqual(copied, [publicationPrompt(page, pet, en)])
    assert.doesNotMatch(copied[0], /"Private|private\.example|zoo_feed_|"id"|ability|@example/i)
  }
})

test('only a public credit is needed to use the complete original drawing in chat', () => {
  for (const lang of [en, zh]) {
    const text = publicationPrompt('publish', pet, lang)
    assert.match(text, /submit_character/)
    assert.match(text, /confirmPublic=false.*confirmPublic=true/)
    const animal = JSON.parse(text.split('\n').at(-1))
    assert.deepEqual(animal, drawing)
    assert.deepEqual(guestCard({ animal, author: { name: 'River' } }).animal, drawing)
    const share = publicationPrompt('share', pet, lang)
    assert.match(share, /share_link/)
    assert.doesNotMatch(share, /Nori|#484bf4|drawAnimal|submit_character|private@example/i)
    for (const prompt of [text, share]) {
      assert.match(prompt, /https:\/\/zoo\.voce\.chat\/mcp/)
      assert.match(prompt, /confirmPublic=false.*confirmPublic=true/)
      assert.doesNotMatch(prompt, /github|pull request|\bPR\b|review link|审核链接/i)
    }
  }
  const sketch = drawing.sketch + ' // zoo_feed_private'
  assert.throws(() => publicationPrompt('publish', { ...pet, sketch }, en))
  assert.throws(() => guestCard({ animal: { ...drawing, sketch }, author: { name: 'River' } }))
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
