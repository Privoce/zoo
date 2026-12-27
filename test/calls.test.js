import assert from 'node:assert/strict'
import { test } from 'node:test'
import { species } from '../public/animals.js'
import { callAnimal, stopCall } from '../public/companion.js'

function context() {
  const played = []
  const audio = {
    currentTime: 1,
    createBuffer(channels, frames, hz) {
      assert.equal(channels, 1)
      assert.equal(hz, 24000)
      assert.ok(frames > hz / 4 && frames < hz * 1.5)
      const samples = new Float32Array(frames)
      return { getChannelData: () => samples }
    },
    createGain: () => ({ connect() {}, gain: { setTargetAtTime() {} } }),
    createBufferSource: () => ({
      connect() {},
      start() {
        played.push(this)
      },
      stop(at) {
        this.stopped = at
      },
    }),
  }
  return { audio, played }
}

test('each species has a distinct, audible call, cached independently of animal name', () => {
  const { audio, played } = context()
  const samples = new Set()
  for (const kind of Object.keys(species)) {
    callAnimal(audio, { species: kind, name: 'First' })
    const clip = played.at(-1).buffer
    const data = clip.getChannelData(0)
    const peak = data.reduce((max, n) => Math.max(max, Math.abs(n)), 0)
    assert.ok(peak > 0.2 && peak < 1, kind)
    samples.add(Buffer.from(data.buffer).toString('base64'))
    callAnimal(audio, { species: kind, name: 'Renamed' })
    assert.equal(played.at(-1).buffer, clip)
  }
  assert.equal(samples.size, Object.keys(species).length)
  assert.equal(played.length, samples.size * 2)
})

test('the guest elephant has a separate call, and switching animals or muting stops playback', () => {
  const { audio, played } = context()
  callAnimal(audio, { species: 'cat', name: 'Bunny' })
  callAnimal(audio, {
    species: 'cat',
    name: 'Bunny',
    sketch: 'drawing',
    author: { handle: 'zoo-af6133e827910407' },
  })
  assert.notEqual(played[0].buffer, played[1].buffer)
  assert.ok(played[0].stopped < 1.1)
  stopCall(audio)
  assert.ok(played[1].stopped < 1.1)
  callAnimal(audio, { species: 'constructor' })
  assert.equal(played.length, 2)
})
