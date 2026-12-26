import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyProfilePR } from '../scripts/verify-animals.mjs'

const owner = 'river-7'
const own = 'animals/river-7.json'
const founder = 'animals/suhan1996.json'
const record = {
  author: { handle: owner, name: 'River', bio: '', links: [] },
  animal: { name: '豆花', species: 'rabbit', color: '#b6a0ef' },
  posts: [
    { id: 1, publishedAt: '2026-01-02T00:00:00Z', category: 'news', title: 'Story', url: 'https://example.org/' },
  ],
}

// Exercise real Git diffs and file modes using disposable trees, without commits or network access.
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'zoo-pr-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const git = (args, input) => execFileSync('git', args, { cwd, input, encoding: 'utf8' }).trim()
  git(['init', '-q'])
  const tree = (files = {}) => {
    git(['read-tree', '--empty'])
    for (const [path, content] of Object.entries(files)) {
      const [mode, value] = Array.isArray(content) ? content : ['100644', content]
      const oid = git(['hash-object', '-w', '--stdin'], typeof value === 'string' ? value : JSON.stringify(value))
      git(['update-index', '--add', '--cacheinfo', mode, oid, path])
    }
    return git(['write-tree'])
  }
  const verify = (base, merge, login = owner) => verifyProfilePR({ base, merge, login }, cwd)
  return { tree, verify, empty: tree(), card: tree({ [own]: record }) }
}

test('the PR author can add, edit and remove their own card including reviewed posts', (t) => {
  const { tree, verify, empty, card } = fixture(t)
  const edit = tree({ [own]: { ...record, animal: { ...record.animal, name: '篝火' } } })
  assert.equal(verify(empty, card), true)
  assert.equal(verify(card, edit), true)
  assert.equal(verify(edit, empty), true)
})

test('a drawing can be reviewed in the same profile with no executable sidecar', (t) => {
  const { tree, verify, empty } = fixture(t)
  const sketch = 'function drawAnimal(p, z) { p.fill(z.color); p.circle(0, 0, 60) }'
  const artist = { ...record, animal: { ...record.animal, sketch } }
  assert.equal(verify(empty, tree({ [own]: artist })), true)
  assert.throws(() => verify(empty, tree({ [own]: artist, 'animals/river-7.js': sketch })))
  artist.animal.sketch = 'function drawAnimal(p, z) { document.title = "secret" }'
  assert.throws(() => verify(empty, tree({ [own]: artist })), /animal.sketch/)
})

test('one changed file, no renamed cards, no changed scripts, and no other account’s profile', (t) => {
  const { tree, verify, empty, card } = fixture(t)
  const other = tree({ [founder]: record })
  assert.throws(() => verify(empty, other))
  assert.throws(() => verify(other, empty))
  assert.throws(() => verify(other, card))
  assert.throws(() => verify(card, other))
  assert.throws(() => verify(empty, card, 'someone-else'))
  assert.throws(() => verify(empty, tree({ [own]: record, 'src/creators.js': 'throw Error()' })))
  assert.throws(() => verify(empty, tree({ [own]: record, 'docs/line\nbreak.md': 'text' })))
  assert.equal(
    verify(empty, tree({ 'animals/README.md': 'docs', 'src/creators.js': 'text' }), 'robot[bot]'),
    false,
  )
})

test('reject malformed or foreign identity and reserved names, including Unicode variants', (t) => {
  const { tree, verify, empty, card } = fixture(t)
  for (const login of ['', '../other', 'abc;echo x', 'river-7\nfoo', '@river-7'])
    assert.throws(() => verify(empty, card, login))
  for (const author of [
    { handle: 'suhan1996' },
    { name: 'Han Su' },
    { name: 'Ｈａｎ－Ｓｕ' },
    { name: '@suhan1996' },
    { name: 'Capybara' },
    { name: 'Capi' },
  ]) {
    const forged = tree({ [own]: { ...record, author: { ...record.author, ...author } } })
    assert.throws(() => verify(empty, forged))
  }
  for (const name of ['Capybara', 'Capi'])
    assert.throws(() => verify(empty, tree({ [own]: { ...record, animal: { ...record.animal, name } } })))
})

test('untrusted files are parsed as data only, with safe errors', (t) => {
  const { tree, verify, empty } = fixture(t)
  for (const content of [
    ['120000', '../src/game.js'],
    ['100755', record],
    'not JSON: secret',
    { ...record, secret: 'token' },
    { ...record, posts: [{ ...record.posts[0], url: 'javascript:alert(1)' }] },
  ]) {
    const proposed = tree({ [own]: content })
    assert.throws(
      () => verify(empty, proposed),
      (error) => !error.message.includes('secret'),
    )
  }
})
