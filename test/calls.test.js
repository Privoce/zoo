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
      assert.ok(frames > hz / 4 && frames < hz * 0.6)
      const samples = new Float32Array(frames)
      return { getChannelData: () => samples }
    },
    createGain: () => ({ connect() {}, gain: { setTargetAtTime() {} } }),
    createBufferSource: () => ({
      connect(node) {
        this.gain = node.gain
      },
      start() {
        const data = this.buffer.getChannelData(0)
        assert.ok(Math.abs(data[0]) < 1e-6 && Math.abs(data.at(-1)) < 1e-6, 'silent edges')
        const peak = data.reduce((max, n) => Math.max(max, Math.abs(n)), 0) * this.gain.value
        assert.ok(peak > 0.01 && peak < 0.05, 'audible but soft after gain')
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
    samples.add(Buffer.from(data.buffer).toString('base64'))
    callAnimal(audio, { species: kind, name: 'Renamed' })
    assert.equal(played.at(-1).buffer, clip)
  }
  assert.equal(samples.size, Object.keys(species).length)
  assert.equal(played.length, samples.size * 2)
})

test('a meow rises and falls, while two short barks have a quiet gap', () => {
  const { audio, played } = context()
  callAnimal(audio, { species: 'cat' })
  callAnimal(audio, { species: 'dog' })
  const [cat, dog] = played.map((source) => source.buffer.getChannelData(0))
  // Count rising zero crossings in equal windows to compare pitches.
  function cycles(start) {
    const offset = Math.floor(cat.length * start)
    let count = 0
    for (let i = offset; i < offset + cat.length / 8; i++) if (cat[i] < 0 && cat[i + 1] >= 0) count++
    return count
  }
  assert.ok(cycles(0.33) > Math.max(cycles(0.02), cycles(0.8)))
  const middle = Math.floor(dog.length / 2)
  assert.ok(dog.slice(middle - 240, middle + 240).every((sample) => sample === 0))
  for (const bark of [dog.slice(0, middle), dog.slice(middle)]) assert.ok(bark.some((sample) => sample > 0.2))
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
