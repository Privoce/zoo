import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pettingGesture } from '../public/animals.js'

test('a stroke and return work in any direction, including slow motion on a small animal', () => {
  for (const [dx, dy] of [
    [1, 0],
    [0, -1],
    [-1, 1],
  ]) {
    const hover = pettingGesture()
    const calls = []
    for (let i = 0; i <= 20; i++) {
      const d = Math.min(i, 20 - i)
      if (hover('Bean', d * dx, d * dy, 48, i * 80)) calls.push(i)
    }
    assert.equal(calls.length, 1)
    assert.ok(calls[0] > 10)
  }
})

test('a pass, a right angle and pointer jitter do not count as petting', () => {
  const hover = pettingGesture()
  for (const [i, [x, y]] of [
    [0, 0],
    [20, 0],
    [45, 0],
    [45, 25],
    [43, 28],
    [46, 27],
    [45, 24],
  ].entries())
    assert.equal(hover('Bean', x, y, 100, i * 60), false)
})

test('a pause, a different animal or a cancelled hover starts a new stroke', () => {
  for (const interrupt of ['pause', 'change', 'cancel']) {
    const hover = pettingGesture()
    hover('Bean', 0, 0, 100, 0)
    hover('Bean', 40, 0, 100, 100)
    if (interrupt === 'change') hover('Milo', 80, 0, 100, 150)
    if (interrupt === 'cancel') hover(null)
    assert.equal(hover('Bean', 0, 0, 100, interrupt === 'pause' ? 1200 : 200), false)
  }
})

test('repeated strokes respect the cooldown even when moving between animals', () => {
  const hover = pettingGesture()
  const stroke = (id, now) => [0, 50, 0].filter((x, i) => hover(id, x, 0, 250, now + i * 50)).length
  assert.equal(stroke('Bean', 0), 1)
  assert.equal(stroke('Bean', 200), 0)
  assert.equal(stroke('Milo', 500), 0)
  assert.equal(stroke('Milo', 1200), 1)
})
