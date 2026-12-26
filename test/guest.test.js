import { test } from 'node:test'
import assert from 'node:assert/strict'
import { z } from 'zod'
import { guestCard, guestSchema, isGuestHandle, verifyGuestCard } from '../src/guest.js'

const author = { name: 'River' }
const animal = { name: 'Kite', species: 'cat', color: '#aabbcc' }
const sketch = 'function drawAnimal(p, z) { p.fill(z.color); p.circle(0, 0, 60) }'
const input = { author, animal }

test('the guest tool exposes a strict, portable schema and stable normalized profile ID', () => {
  const schema = z.toJSONSchema(guestSchema.extend({ confirmPublic: z.boolean() }), { target: 'draft-7' })
  assert.deepEqual(schema.required, ['author', 'animal', 'confirmPublic'])
  assert.equal(schema.properties.author.additionalProperties, false)
  assert.doesNotMatch(JSON.stringify(schema), /allOf|\\p\{/)
  const card = guestCard(input)
  assert.deepEqual(card, {
    author: { handle: 'zoo-13d14a78c1f5efed', name: 'River', bio: '', links: [] },
    animal,
  })
  assert.deepEqual(verifyGuestCard(JSON.parse(JSON.stringify(card))), card)
  const reordered = {
    animal: { color: '#AAbbCC', species: 'cat', name: 'Kite ' },
    author: { links: [], name: ' River', bio: ' ' },
  }
  assert.deepEqual(guestCard(reordered), card)
  assert.equal(isGuestHandle(card.author.handle.toUpperCase()), true)
  for (const invalid of ['zoo-1', 'zoo-xyz3456789012345', 'abc', null, card.author.handle + '-suffix'])
    assert.equal(isGuestHandle(invalid), false)
})

test('custom drawings and public HTTPS links round-trip with identical IDs across retries', () => {
  const drawing = { ...animal, sketch }
  const link = { title: 'Work', url: 'https://example.org/sketch' }
  const card = guestCard({ author: { name: 'René', links: [link] }, animal: drawing })
  assert.equal(card.animal.sketch, sketch)
  assert.notEqual(card.author.handle, guestCard(input).author.handle)
  assert.deepEqual(verifyGuestCard(card), card)
  assert.deepEqual(
    guestCard({
      author: { name: 'Rene\u0301', links: [{ url: link.url, title: ' Work ' }] },
      animal: { sketch, ...animal },
    }),
    card,
  )
  for (const url of [
    'http://example.org/',
    'https://localhost/',
    'https://192.168.42.1/',
    'https://[::1]/',
    'https://user:secret@example.org/',
    'https://example.org/?token=secret',
    'javascript:alert(1)',
  ])
    assert.throws(() => guestCard({ author: { ...author, links: [{ ...link, url }] }, animal }), /links/)
})

test('guests cannot choose identities, send private data fields or impersonate the founder', () => {
  for (const patch of [
    { name: 'H.a.n S.u' },
    { name: '@suhan1996' },
    { name: 'Ｃａｐｉ' },
    { name: 'Capybara' },
    { name: 'river\n' },
    { name: 'river\ud800' },
    { handle: 'river' },
    { email: 'secret@example.org' },
    { bio: 'x'.repeat(141) },
    { links: [{ title: 'Art', url: 'https://example.org/', token: 'secret' }] },
  ])
    assert.throws(() => guestCard({ author: { ...author, ...patch }, animal }))
  for (const patch of [{ posts: [] }, { ability: {} }, { handle: 'foo' }, { email: 'secret' }])
    assert.throws(() => guestCard({ ...input, ...patch }))
  for (const patch of [
    { name: 'ＣＡＰＩ' },
    { name: 'Suhan1996' },
    { name: 'Ｃａｐｙｂａｒａ' },
    { sketch: 'function drawAnimal(p, z) { window.open("secret") }' },
    { sketch: sketch + '//\u202e' },
    { sketch: sketch + '//' + '猫'.repeat(3000) },
    { token: 'secret' },
  ])
    assert.throws(
      () => guestCard({ author, animal: { ...animal, ...patch } }),
      (error) => !error.message.includes('secret'),
    )
})

test('canonical verification rejects alternate IDs, unexpected fields, edits and existing handles', () => {
  const card = guestCard(input)
  for (const patch of [
    { ...card, author: { ...card.author, handle: 'zoo-0000000000000000' } },
    { ...card, author: { ...card.author, name: 'River ' } },
    { ...card, author },
    { ...card, animal: { ...animal, color: '#AABBCC' } },
    { ...card, animal: { ...animal, species: 'fox' } },
    { ...card, posts: [] },
    { ...card, ability: {} },
    null,
  ])
    assert.throws(() => verifyGuestCard(patch))
  const conflict = { ...card, author: { ...card.author, handle: card.author.handle.toUpperCase() } }
  for (const duplicate of [card, conflict]) {
    assert.throws(() => guestCard(input, [duplicate]))
    assert.throws(() => verifyGuestCard(card, [duplicate]))
  }
})
