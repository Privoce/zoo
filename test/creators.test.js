import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { loadCreators, validateCreator } from '../src/creators.js'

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
  assert.equal(founder.animal.name, 'Capi')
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
