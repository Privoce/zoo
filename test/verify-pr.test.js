import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyProfilePR } from '../scripts/verify-animals.mjs'
import { guestCard } from '../src/guest.js'
import { makeGuestPost, postID } from '../src/posts.js'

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
function fixture(t, trusted = []) {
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
  const creatorsDir = join(cwd, 'animals')
  mkdirSync(creatorsDir)
  for (const card of trusted) writeFileSync(join(creatorsDir, card.author.handle + '.json'), JSON.stringify(card))
  const verify = (base, merge, login = owner, head = {}) =>
    verifyProfilePR({ base, merge, login, ...head }, cwd, creatorsDir)
  return { tree, verify, empty: tree(), card: tree({ [own]: record }) }
}

test('the PR author can add, edit and remove their own card including reviewed posts', (t) => {
  const { tree, verify, empty, card } = fixture(t)
  const edit = tree({ [own]: { ...record, animal: { ...record.animal, name: '篝火' } } })
  assert.equal(verify(empty, card), true)
  assert.equal(verify(card, edit), true)
  assert.equal(verify(edit, empty), true)
})

test('a GitHub account cannot take over a built-in gallery animal', (t) => {
  const { tree, verify, empty } = fixture(t)
  const login = 'Zoo-Yuzu'
  const entry = { ...record, author: { ...record.author, handle: login } }
  assert.throws(() => verify(empty, tree({ ['animals/' + login + '.json']: entry }), login))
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

test('only the public repository workflow can propose a new guest card on its matching branch', (t) => {
  const { tree, verify, empty } = fixture(t)
  const bot = 'github-actions[bot]'
  const guest = guestCard({ author: { name: 'River' }, animal: record.animal })
  const { handle } = guest.author
  const file = 'animals/' + handle + '.json'
  const proposed = tree({ [file]: guest })
  const head = { headRepo: 'Privoce/zoo', headRef: 'zoo/submit-' + handle }
  assert.equal(verify(empty, proposed, bot, head), true)
  for (const login of ['suhan1996', owner, handle, 'other[bot]'])
    assert.throws(() => verify(empty, proposed, login, head))
  for (const patch of [
    { headRepo: 'elsewhere/zoo' },
    { headRepo: undefined },
    { headRef: 'zoo/submit-river-7' },
    { headRef: 'zoo/submit-zoo-0000000000000000' },
    { headRef: undefined },
  ])
    assert.throws(() => verify(empty, proposed, bot, { ...head, ...patch }))
  const upper = handle.toUpperCase()
  const fake = tree({ ['animals/' + upper + '.json']: { ...guest, author: { ...guest.author, handle: upper } } })
  assert.throws(() => verify(empty, fake, upper))
})

test('automation cannot change any existing profile, bypass content IDs, or include other files', (t) => {
  const { tree, verify, empty } = fixture(t)
  const guest = guestCard({ author: { name: 'River' }, animal: record.animal })
  const { handle } = guest.author
  const file = 'animals/' + handle + '.json'
  const bot = (base, merge) =>
    verify(base, merge, 'github-actions[bot]', {
      headRepo: 'Privoce/zoo',
      headRef: 'zoo/submit-' + handle,
    })
  const proposed = tree({ [file]: guest })
  assert.throws(() => bot(proposed, empty))
  assert.throws(() => bot(tree({ [file]: 'existing' }), proposed))
  const variant = { ['animals/' + handle.toUpperCase() + '.json']: guest }
  assert.throws(() => bot(tree(variant), tree({ ...variant, [file]: guest })))
  for (const files of [
    { [file]: guest, 'src/x.js': 'throw Error()' },
    { [file]: guest, [own]: record },
    { [file]: ['120000', '../src/x.js'] },
    { [file]: ['100755', guest] },
    { [file]: { ...guest, posts: [] } },
    { [file]: guestCard({ author: { name: 'Other' }, animal: record.animal }) },
    { [file]: { ...guest, author: { ...guest.author, name: 'Other' } } },
    { [founder]: guest },
  ])
    assert.throws(() => bot(empty, tree(files)))
})

test('only the repository bot may propose a link for an existing guest on its content-bound branch', (t) => {
  const guest = guestCard({ author: { name: 'River' }, animal: record.animal })
  const { tree, verify } = fixture(t, [guest])
  const { handle } = guest.author
  const profiles = { ['animals/' + handle + '.json']: guest }
  const base = tree(profiles)
  const post = { url: 'https://example.org/news', title: 'A story', category: 'news' }
  const card = makeGuestPost(handle, post)
  const id = postID(card)
  const file = 'animals/posts/' + id + '.json'
  const proposed = tree({ ...profiles, [file]: card })
  const bot = 'github-actions[bot]'
  const head = { headRepo: 'Privoce/zoo', headRef: 'zoo/submit-' + id }
  assert.equal(verify(base, proposed, bot, head), true)
  for (const login of [owner, handle, id, 'other[bot]']) assert.throws(() => verify(base, proposed, login, head))
  for (const patch of [
    { headRepo: 'elsewhere/zoo' },
    { headRef: 'zoo/submit-' + handle },
    { headRef: 'zoo/submit-link-0000000000000000' },
    { headRef: undefined },
  ])
    assert.throws(() => verify(base, proposed, bot, { ...head, ...patch }))

  const different = makeGuestPost(handle, { ...post, url: 'https://example.org/another' })
  const unknown = makeGuestPost(
    guestCard({ author: { name: 'Other' }, animal: record.animal }).author.handle,
    post,
  )
  const unexpected = 'animals/posts/' + postID(unknown) + '.json'
  assert.throws(() =>
    verify(base, tree({ ...profiles, [unexpected]: unknown }), bot, {
      ...head,
      headRef: 'zoo/submit-' + postID(unknown),
    }),
  )
  for (const files of [
    { [file]: different },
    { [file]: { ...card, animal: record.animal } },
    { [file]: { ...card, author: guest.author } },
    { [file]: { ...card, handle: 'suhan1996' } },
    { [file]: ['120000', '../other.json'] },
    { [file]: ['100755', card] },
    { [file]: card, [own]: record },
    { [file]: card, 'src/posts.js': 'throw Error()' },
    { ['animals/' + id + '.json']: card },
  ])
    assert.throws(() => verify(base, tree({ ...profiles, ...files }), bot, head))
  const previous = tree({ ...profiles, [file]: 'previous content' })
  for (const login of [bot, owner]) {
    assert.throws(() => verify(previous, proposed, login, head))
    assert.throws(() => verify(proposed, base, login, head))
  }
})

test('the entire guest posts directory is reserved, even for files without a JSON extension', (t) => {
  const { tree, verify, empty } = fixture(t)
  for (const file of ['animals/posts', 'animals/posts/other.txt', 'animals/POSTS/sub/path']) {
    const proposal = tree({ [file]: 'text' })
    assert.throws(() => verify(empty, proposal))
    assert.throws(() => verify(proposal, empty))
    assert.throws(() => verify(proposal, tree({ [file]: 'changed' })))
  }
})
