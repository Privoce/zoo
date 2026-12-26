import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createClock } from '../public/clock.js'

const morning = new Date(2026, 1, 1, 9, 15, 30)
const evening = new Date(2026, 1, 1, 18, 42)

test('speed, local tide and clock offsets are independent of the supplied wall clock', () => {
  const clock = createClock()
  const before = +morning
  assert.deepEqual(clock.sample(morning, 1, 2, 0), { t: 2, minute: 555.5 })
  assert.deepEqual(clock.sample(morning, 2, 0.5, -2.5), { t: 3, minute: 405.5 })
  assert.equal(+morning, before)
  assert.equal(clock.snapshot(), null)
})

test('pausing preserves the same drawing time across a reload and resuming returns to local time', () => {
  const clock = createClock()
  clock.sample(morning, 2, 1, 0)
  const frame = clock.sample(morning, 5, 0, 1)
  assert.deepEqual(frame, { t: 2, minute: 615.5 })
  assert.deepEqual(clock.sample(evening, 1, 0, 1), frame)
  const restored = createClock(JSON.parse(JSON.stringify(clock.snapshot())))
  assert.deepEqual(restored.sample(evening, 4, 0, 1), frame)
  assert.deepEqual(restored.sample(evening, 4, 0, -1), { t: 2, minute: 495.5 })
  assert.deepEqual(restored.sample(evening, 2, 1, 0), { t: 4, minute: 1122 })
  assert.equal(restored.snapshot(), null)
})
