import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { unzipSync } from 'fflate'
import { galleryIds, galleryHandle, localSubscriptions } from '../public/starter.js'
import { guestCard } from '../src/guest.js'
import { gallerySources } from '../src/creators.js'
import { loadCatalog } from '../src/catalog.js'
import { library, staticFiles } from '../src/server.js'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'zoo-library-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('the reviewed gallery, direct cards and merged guest cards ship in one directory with no extra follows', (t) => {
  const dir = fixture(t)
  const base = 'https://example.org'
  const add = (card) => writeFileSync(join(dir, card.author.handle + '.json'), JSON.stringify(card))
  const founder = JSON.parse(readFileSync(new URL('../animals/suhan1996.json', import.meta.url)))
  add(founder)
  const submitted = guestCard({
    author: { name: 'Lin' },
    animal: {
      name: 'Echo',
      species: 'fox',
      color: '#222222',
      sketch: 'function drawAnimal(p,z){p.circle(0,0,50)}',
    },
  })
  assert.equal(library(base, dir).feeds.has('creator_' + submitted.author.handle), false)
  const direct = {
    author: { handle: 'river', name: 'River', bio: '', links: [] },
    animal: { name: 'Rain', species: 'cat', color: '#123abc' },
  }
  add(direct)
  add(submitted)
  const snapshot = library(base, dir)
  const files = staticFiles(snapshot)
  const directory = JSON.parse(files.get('creators.json'))
  const handles = [
    founder.author.handle,
    direct.author.handle,
    submitted.author.handle,
    ...gallerySources().map(galleryHandle),
  ]
  assert.deepEqual(directory.map(({ author }) => author.handle).sort(), handles.sort())
  assert.deepEqual(
    directory.find((c) => c.author.handle === submitted.author.handle),
    submitted,
  )
  assert.deepEqual(
    directory.find((c) => c.author.handle === direct.author.handle),
    direct,
  )
  const archive = unzipSync(files.get('capi/capi.zip'))
  assert.deepEqual(JSON.parse(Buffer.from(archive['creators.json'])), directory)
  assert.deepEqual(JSON.parse(files.get('capi/creators.json')), directory)
  assert.equal(
    Buffer.from(archive['subscriptions.js']).toString(),
    localSubscriptions({ creator_suhan1996: 'follow' }),
  )
  for (const handle of handles) {
    const id = 'creator_' + handle
    assert.ok(files.get('feed/library.xml').includes('<zoo:profile handle="' + handle + '">'))
    assert.ok(files.get('feed/' + id + '.xml').includes('<zoo:animal id="' + id + '"'))
    assert.ok(snapshot.feeds.has(id))
  }
  for (const id of galleryIds) {
    const handle = galleryHandle(id)
    const { animal, author } = directory.find((c) => c.author.handle === handle)
    assert.equal(author.name, 'Zoo')
    assert.doesNotMatch(animal.sketch, /ZOO:PLAYER|function setup/)
    const source = readFileSync(new URL('../examples/characters/' + id + '.js', import.meta.url), 'utf8')
    assert.ok(source.includes(animal.sketch))
    assert.equal(files.get('feed/creator_' + handle + '.js'), source)
    assert.equal(Buffer.from(archive[id + '.js']).toString(), source)
  }
})

test('reserved gallery handles cannot be shadowed by JSON profiles, including case variants', (t) => {
  const dir = fixture(t)
  const handle = galleryHandle('yuzu').toUpperCase()
  const author = { handle, name: 'River', bio: '', links: [] }
  const animal = { name: 'Cloud', species: 'fox', color: '#333333' }
  writeFileSync(join(dir, handle + '.json'), JSON.stringify({ author, animal }))
  assert.throws(() => loadCatalog(dir), /保留标识/)
})

test('a new standalone sketch enters the library without editing the example list or executing its player', (t) => {
  const cards = fixture(t)
  const drawings = fixture(t)
  const animal = { name: 'Robin', species: 'fox', color: '#dec240' }
  const sketch = 'function drawAnimal(p, z) { p.circle(0,0,13) }'
  const code = '// ZOO/2 ' + JSON.stringify(animal) + '\n' + sketch + '\n// ZOO:PLAYER\nthrow Error("never run")'
  writeFileSync(join(drawings, 'robin.js'), code)
  const rows = loadCatalog(cards, drawings)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].author.handle, 'zoo-robin')
  assert.deepEqual(rows[0].animal, { ...animal, sketch })
  writeFileSync(join(drawings, '1111111111111111.js'), code)
  assert.throws(() => loadCatalog(cards, drawings), /Invalid gallery filename/)
})
