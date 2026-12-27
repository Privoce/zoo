import assert from 'node:assert/strict'
import { test } from 'node:test'
import { previewDrafts } from '../public/draft.js'
import { starterAnimal } from '../public/starter.js'

function tab() {
  const entries = new Map()
  return {
    sessionStorage: {
      getItem: (k) => entries.get(k) ?? null,
      setItem: (k, v) => entries.set(k, v),
      removeItem: (k) => entries.delete(k),
    },
    history: {
      state: { zooLanguage: 'zh' },
      replaceState(value) {
        this.state = value
      },
    },
    entries,
  }
}

const original = { ...starterAnimal, id: 'mine', feedKey: 'secret' }
const draft = { ...starterAnimal, color: '#ffd93d' }

test('drafts carry only appearance and bind to the exact original and local file revision', () => {
  const view = tab()
  const drafts = previewDrafts(view)
  assert.ok(drafts.keep({ original, draft, notes: 'secret' }, 'v1'))
  assert.doesNotMatch([...view.entries.values()][0], /secret/)
  assert.equal(previewDrafts(tab()).restore(original, 'v1'), undefined)
  assert.deepEqual(previewDrafts(view).restore(original, 'v1'), { original, draft })
  assert.equal(drafts.restore(original, 'v2'), undefined)
  assert.equal(view.entries.size, 0)
  drafts.keep({ original, draft })
  assert.equal(drafts.restore({ ...original, name: 'Echo' }), undefined)
  assert.equal(view.entries.size, 0)
})

test('malformed data or unsafe drawing code cannot become a restored preview', () => {
  const view = tab()
  const drafts = previewDrafts(view)
  for (const data of [{ name: 'Fox' }, { ...draft, color: 'bad' }, { ...draft, sketch: 'window.open()' }]) {
    drafts.keep({ original, draft: data })
    assert.equal(drafts.restore(original), undefined)
    assert.equal(view.entries.size, 0)
  }
})

test('an embedded preview with session storage disabled can recover and discard via history', () => {
  const view = tab()
  Object.defineProperty(view, 'sessionStorage', {
    get() {
      throw Error('Storage blocked')
    },
  })
  const drafts = previewDrafts(view)
  assert.equal(drafts.keep({ original, draft }), true)
  assert.deepEqual(previewDrafts(view).restore(original), { original, draft })
  drafts.clear()
  assert.equal(drafts.restore(original), undefined)
  assert.deepEqual(view.history.state, { zooLanguage: 'zh' })
  view.history.replaceState = () => {
    throw Error('History blocked')
  }
  assert.equal(drafts.keep({ original, draft }), false)
})
