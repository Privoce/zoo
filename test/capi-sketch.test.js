import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { capiPage, capiSketch } from '../src/capi-sketch.js'
import { starterAnimal } from '../public/starter.js'

const { animal } = JSON.parse(readFileSync(new URL('../animals/suhan1996.json', import.meta.url)))

// Exercise the distributed script itself, with a controllable clock and a
// canvas that records Capybara's transforms, pigment and visible text.
function sketch(hash = '', behavior, zooPet, zooSubscriptions, zooDirectory) {
  let now = 0,
    frame,
    hashchange,
    ariaLabel
  const context = {
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    clip() {
      frame.clips++
    },
    ellipse(x, y, rx, ry) {
      frame.ellipses.push({ x, y, rx, ry, color: this.fillStyle })
    },
    bezierCurveTo(cx1, cy1, cx2, cy2, x, y) {
      frame.curves.push({ x, y, color: this.fillStyle })
    },
    scale() {},
    lineTo() {},
    fillRect() {
      frame.paper = this.fillStyle
    },
    fill() {
      frame.colors.add(this.fillStyle)
      if (this.fillStyle === '#321a16') frame.faceFills++
    },
    translate(x, y) {
      frame.positions.push([x, y])
    },
    rotate(angle) {
      frame.angles.push(angle)
    },
    stroke() {
      frame.strokes++
    },
    fillText(name) {
      frame.labels.push(name)
    },
  }
  const p = {
    windowWidth: 900,
    windowHeight: 600,
    location: { hash },
    performance: { now: () => now },
    drawingContext: context,
    noise: () => 0.5,
    addEventListener(type, fn) {
      assert.equal(type, 'hashchange')
      hashchange = fn
    },
    pixelDensity() {},
    frameRate() {},
    createCanvas(w, h) {
      this.resizeCanvas(w, h)
      return {
        elt: {
          setAttribute(key, value) {
            if (key === 'aria-label') ariaLabel = value
          },
        },
      }
    },
    resizeCanvas(w, h) {
      this.width = w
      this.height = h
    },
    capiGreeting: behavior,
    zooPet,
    zooSubscriptions,
    zooDirectory,
  }
  runInNewContext(capiSketch(animal), { window: p, Path2D: class {} })
  p.setup()
  return {
    p,
    hash(value) {
      p.location.hash = value
      hashchange()
    },
    draw(ms) {
      now = ms
      frame = {
        positions: [],
        angles: [],
        colors: new Set(),
        labels: [],
        ellipses: [],
        curves: [],
        clips: 0,
        strokes: 0,
        faceFills: 0,
        ariaLabel,
      }
      p.draw()
      return frame
    },
  }
}

test('Capybara tracks a nearby pointer with two highlighted black pupils and ignores a distant one', () => {
  const viewer = sketch()
  const rest = viewer.draw(350)
  assert.deepEqual(rest.labels, [])
  assert.equal(rest.ariaLabel, 'Capybara')
  function pupils(x) {
    viewer.p.mouseX = x
    viewer.p.mouseY = 300
    const frame = viewer.draw(350)
    assert.deepEqual(frame.colors, rest.colors)
    assert.deepEqual(frame.labels, ['Capybara'])
    const dots = frame.ellipses.filter((e) => e.color === '#000')
    const glints = frame.ellipses.filter((e) => e.color === '#fff')
    assert.equal(dots.length, 2)
    assert.equal(glints.length, 2)
    for (const [i, dot] of dots.entries()) {
      // Each eye spans about one tenth of the 100-unit body.
      assert.ok(dot.rx >= 4.5 && dot.rx <= 5.5)
      assert.ok(dot.ry >= dot.rx * 0.9 && dot.ry < dot.rx)
      const area = (glints[i].rx * glints[i].ry) / (dot.rx * dot.ry)
      assert.ok(area > 0.04 && area < 0.08)
    }
    return dots
  }
  const left = pupils(385)
  const right = pupils(515)
  assert.ok(left[0].x * right[0].x < 0)
  assert.ok(left[1].x * right[1].x < 0)
  for (const x of [5, 895, -1]) {
    viewer.p.mouseX = x
    assert.deepEqual(viewer.draw(350), rest)
  }
})

test('Capybara rests with two closed lids and wakes for a nearby pointer or greeting', () => {
  const viewer = sketch()
  const open = viewer.draw(500)
  assert.equal(open.ellipses.length, 4)
  // The muzzle sits well below the eyes, with room for the lip above the chin.
  for (const ms of [500, 2600, 4200]) {
    const frame = viewer.draw(ms)
    const [, muzzleY] = frame.positions.at(-1)
    assert.ok(muzzleY >= 12 && muzzleY <= 16)
  }
  for (const t of [1600, 2600, 3600, 12000]) {
    const rest = viewer.draw(t)
    assert.equal(rest.ellipses.length, 0)
    assert.equal(rest.faceFills, open.faceFills + 2)
    assert.equal(rest.strokes, open.strokes)
  }
  assert.equal(viewer.draw(4200).ellipses.length, 4)
  viewer.p.mouseY = 282
  viewer.p.mouseX = 895
  assert.equal(viewer.draw(2600).ellipses.length, 0)
  viewer.p.mouseX = 455
  assert.equal(viewer.draw(2600).ellipses.length, 4)
  const hello = sketch('#greet', () => ({ joy: 1 })).draw(2600)
  assert.equal(hello.ellipses.length, 0)
  assert.equal(hello.faceFills, open.faceFills)
  assert.equal(hello.strokes, open.strokes + 2)
})

test('each imported drawing in a file preview receives its own nearby pointer signal', () => {
  const mine = { name: 'Milo', species: 'cat', color: '#484bf4', sketch: 'custom' }
  const directory = [{ author: { handle: 'artist' }, animal: { ...mine, name: 'Yuzu' } }]
  const viewer = sketch('', undefined, mine, { creator_artist: 'adopt' }, directory)
  viewer.p.windowWidth = 1900
  viewer.p.windowResized()
  const eyes = {}
  viewer.p.zooPaint = (_, pet, x, y, size, t, gx, gy) => {
    eyes[pet.name] = { gx, gy }
    return true
  }
  const idle = viewer.draw(500)
  assert.deepEqual(idle.labels, [])
  assert.equal(idle.ariaLabel, 'Milo / Yuzu')
  const rest = { ...eyes }
  viewer.p.mouseY = 300
  viewer.p.mouseX = 400
  assert.deepEqual(viewer.draw(500).labels, ['Milo'])
  assert.notDeepEqual(eyes.Milo, rest.Milo)
  assert.deepEqual(eyes.Yuzu, rest.Yuzu)
  viewer.p.mouseX = 1500
  assert.deepEqual(viewer.draw(500).labels, ['Yuzu'])
  assert.deepEqual(eyes.Milo, rest.Milo)
  assert.notDeepEqual(eyes.Yuzu, rest.Yuzu)
  viewer.p.mouseX = 1260
  const nearby = viewer.draw(500)
  assert.notDeepEqual(eyes.Yuzu, rest.Yuzu)
  assert.deepEqual(nearby.labels, [])
  assert.equal(nearby.ariaLabel, idle.ariaLabel)
})

test('The offline viewer loads local dependencies in order and exports only display data', () => {
  const html = capiPage()
  assert.deepEqual(
    [...html.matchAll(/src="([^"]+)"/g)].map((m) => m[1]),
    [
      './p5.min.js',
      './mine.js',
      './subscriptions.js',
      './directory.js',
      './greeting.js',
      './artist.js',
      './capi.js',
    ],
  )
  const js = capiSketch({ ...animal, secret: 'not-for-export', author: { email: 'private@example.org' } })
  assert.equal(js, capiSketch(animal))
  assert.doesNotMatch(html + js, /https?:|fetch\(|postMessage|localStorage|sessionStorage|WebSocket/)
})

test('the file preview uses the local language list without fetching or storing preferences', () => {
  const p = {
    navigator: { languages: ['fr-FR', 'zh-CN', 'en-US'] },
    document: { documentElement: {}, querySelector: () => true },
    addEventListener() {},
  }
  runInNewContext(capiSketch(animal), { window: p })
  assert.equal(p.document.documentElement.lang, 'zh')
})

test('the offline player shows one original Milo, and keeps a custom cat distinct', () => {
  const directory = [{ author: { handle: 'zoo-milo' }, animal: starterAnimal }]
  const selected = { 'creator_zoo-milo': 'adopt' }
  const roster = (pet) => sketch('', undefined, pet, selected, directory).draw(500).ariaLabel
  assert.equal(roster(starterAnimal), 'Milo')
  assert.equal(roster({ ...starterAnimal, color: '#484bf4' }), 'Milo')
  assert.equal(roster({ ...starterAnimal, name: 'Echo' }), 'Echo / Milo')
  assert.equal(roster({ ...starterAnimal, color: '#ba1133' }), 'Milo / Milo')
})

test('file preview draws all adoptions, including legacy follows, once on the same canvas', () => {
  const mine = { name: 'Pip', species: 'rabbit', color: '#b6a0ef' }
  const directory = ['Milo', 'Vela', 'Yuzu'].map((name) => ({
    author: { handle: 'zoo-' + name.toLowerCase() },
    animal: { ...starterAnimal, name },
  }))
  const selected = { 'creator_zoo-milo': 'follow', 'creator_zoo-vela': 'adopt', 'creator_zoo-yuzu': 'adopt' }
  directory.push({ author: { handle: 'suhan1996' }, animal })
  const withoutCapybara = sketch('', undefined, mine, selected, directory)
  assert.equal(withoutCapybara.draw(500).ariaLabel, 'Pip / Milo / Vela / Yuzu')
  for (const mode of ['adopt', 'follow']) {
    const choices = Object.freeze({ ...selected, creator_suhan1996: mode })
    const viewer = sketch('#greet', () => ({ tilt: 0.25 }), mine, choices, directory)
    const first = viewer.draw(700)
    assert.deepEqual(first.labels, [])
    assert.equal(first.ariaLabel, 'Pip / Capybara / Milo / Vela / Yuzu')
    assert.equal(first.angles[0], 0.25)
    for (const [x, y, name] of [
      [150, 140, 'Capybara'],
      [450, 140, 'Pip'],
      [750, 140, 'Milo'],
      [300, 440, 'Vela'],
      [600, 440, 'Yuzu'],
    ]) {
      viewer.p.mouseX = x
      viewer.p.mouseY = y
      assert.deepEqual(viewer.draw(700).labels, [name])
    }
    viewer.p.windowWidth = 320
    viewer.p.windowResized()
    assert.deepEqual(viewer.draw(1000).labels, first.labels)
  }
  assert.equal(sketch('', undefined, mine, {}, directory).draw(500).ariaLabel, 'Pip')
})

test('Ordinary loads stay quiet and every explicit trigger starts its own three-second interval', () => {
  const calls = []
  const viewer = sketch('', (p, elapsed) => {
    assert.equal(p, viewer.p)
    calls.push(elapsed)
    return { joy: 1 }
  })
  viewer.draw(0)
  viewer.hash('#not-greet')
  viewer.draw(500)
  assert.deepEqual(calls, [])
  viewer.hash('#greet')
  viewer.draw(500)
  viewer.draw(1000)
  viewer.draw(3499)
  viewer.draw(3500)
  assert.deepEqual(calls, [0, 0.5, 2.999])
  viewer.p.greetCapi()
  viewer.draw(4000)
  viewer.p.greetCapi()
  viewer.draw(4100)
  assert.deepEqual(calls.slice(3), [0.5, 0.1])
})

test('Initial #greet uses only motion fields and returns to the same idle rendering', () => {
  const idle = sketch()
  const viewer = sketch('#greet', () => ({
    lift: 0.1,
    tilt: 0.25,
    joy: 1,
    gazeX: 0.5,
    gazeY: -0.5,
    name: 'Changed',
    color: '#000001',
    species: 'cat',
    text: 'hello',
  }))
  const before = idle.draw(500)
  const active = viewer.draw(500)
  assert.equal(active.paper, '#f6f5ef')
  assert.deepEqual(active.labels, [])
  assert.equal(active.ariaLabel, 'Capybara')
  assert.ok(active.colors.has(animal.color))
  assert.ok(!active.colors.has('#000001'))
  assert.equal(active.angles[0], 0.25)
  assert.ok(active.positions[0][1] < before.positions[0][1])
  assert.ok(active.strokes > before.strokes)
  assert.deepEqual(viewer.draw(3000), idle.draw(3000))
})

test('A bad local gesture cannot break later frames, and the standalone sketch works without it', () => {
  const viewer = sketch('#greet', () => {
    throw Error('unfinished edit')
  })
  const idle = sketch()
  assert.deepEqual(viewer.draw(400), idle.draw(400))
  viewer.p.capiGreeting = () => ({ lift: Infinity, tilt: NaN, gazeX: '1', joy: -4 })
  assert.deepEqual(viewer.draw(500), idle.draw(500))
  viewer.p.capiGreeting = () => ({ lift: 1e6, tilt: -1e6, joy: 50 })
  const bounded = viewer.draw(600)
  assert.ok(bounded.positions[0][1] > 0)
  assert.ok(Math.abs(bounded.angles[0]) < 1)
  delete viewer.p.capiGreeting
  assert.notDeepEqual(viewer.draw(750), idle.draw(750))
  viewer.p.windowWidth = 375
  viewer.p.windowResized()
  assert.equal(viewer.p.width, 375)
})

test('Milo turns equally far to either side of center while idle and when tracking the pointer', () => {
  const viewer = sketch('', undefined, starterAnimal, {})
  // The face is translated relative to the center of the head.
  const faceX = (ms) => viewer.draw(ms).positions[1][0]
  const idle = Array.from({ length: 201 }, (_, i) => faceX(i * 100))
  const left = Math.min(...idle)
  const right = Math.max(...idle)
  assert.ok(Math.abs(idle[0]) < 0.5)
  assert.ok(left < 0 && right > 0)
  assert.ok(Math.abs(left + right) < 0.05)
  viewer.p.mouseY = 282
  viewer.p.mouseX = 400
  const nearLeft = faceX(500)
  viewer.p.mouseX = 500
  assert.ok(nearLeft < left)
  assert.ok(Math.abs(nearLeft + faceX(500)) < 0.01)
})

test('recoloring a cat preserves its eyes, face and paw shapes even after a rename', () => {
  for (const name of ['Milo', 'Maru']) {
    const pet = { ...starterAnimal, name }
    const before = sketch('', undefined, pet, {}).draw(500)
    const after = sketch('', undefined, { ...pet, color: '#b7a4df' }, {}).draw(500)
    const shapes = (frame) => frame.ellipses.map(({ x, y, rx, ry }) => [x, y, rx, ry])
    assert.deepEqual(shapes(after), shapes(before))
    assert.deepEqual(after.positions, before.positions)
    assert.ok(after.colors.has('#ffc064') && after.colors.has('#b7a4df'))
    assert.ok(!after.colors.has(starterAnimal.color))
  }
})

test('offline Milo tilts the lids at middle distance without shrinking the eyes or pupils', () => {
  const old = { name: 'Milo', species: 'cat', color: '#484bf4' }
  const viewer = sketch('', undefined, old, {})
  const rest = viewer.draw(500)
  assert.deepEqual(rest, sketch('', undefined, starterAnimal, {}).draw(500))
  for (const frame of [viewer.draw(0), rest]) {
    assert.equal(frame.clips, 0)
    assert.equal(frame.ellipses.filter((e) => e.color === '#ffc064').length, 2)
  }
  viewer.p.mouseY = 280
  viewer.p.mouseX = 615
  const focused = viewer.draw(500)
  assert.equal(focused.clips, 2)
  assert.ok(focused.colors.has('#ffc064'))
  assert.deepEqual(focused.labels, [])
  viewer.p.mouseX = 500
  const near = viewer.draw(500)
  assert.equal(near.clips, 0)
  assert.ok(near.colors.has('#ffc064'))
  const sizes = (frame, color) => frame.ellipses.filter((e) => e.color === color).map(({ rx, ry }) => [rx, ry])
  for (const color of ['#ffc064', '#172339']) {
    assert.equal(sizes(rest, color).length, 2)
    assert.deepEqual(sizes(focused, color), sizes(rest, color))
    assert.deepEqual(sizes(near, color), sizes(rest, color))
  }
  const peaks = (frame) => frame.curves.filter((c) => c.color === '#ffc064' && c.y < 0)
  const round = peaks(rest)
  const angled = peaks(focused)
  assert.equal(angled.length, 2)
  for (const [i, peak] of angled.entries()) {
    assert.equal(peak.y, round[i].y)
    assert.ok(peak.x > round[i].x)
  }
  viewer.p.mouseX = 5
  assert.deepEqual(viewer.draw(500), rest)
})

test('a local personal animal renders next to Capybara and never replaces the author', () => {
  const mine = { name: 'Milo', species: 'cat', color: '#484bf4' }
  const optedOut = sketch('#greet', undefined, mine, {}).draw(1200)
  assert.equal(optedOut.ariaLabel, 'Milo')
  assert.ok(!optedOut.colors.has(animal.color))
  for (const hash of ['', '#greet']) {
    const frame = sketch(hash, undefined, mine).draw(1300)
    assert.equal(frame.ariaLabel, 'Milo / Capybara')
    assert.ok(frame.colors.has(starterAnimal.color))
    assert.ok(!frame.colors.has('#484bf4'))
    assert.ok(frame.colors.has(animal.color))
  }
  for (const name of ['Capybara', 'Capi', 'Han Su'])
    assert.equal(sketch('', undefined, { ...mine, name }).draw(200).ariaLabel, 'Capybara')
})

test('an unfinished personal edit cannot leave the offline canvas empty or undo an opt-out', () => {
  const broken = { name: '晨雾🦌', species: 'deer', color: '#52a4d7' }
  for (const pet of [broken, undefined]) {
    const frame = sketch('#greet', undefined, pet, {}).draw(500)
    assert.match(frame.ariaLabel, /^Milo \/ /)
    assert.ok(frame.labels.some((label) => label.includes('mine.js')))
    assert.doesNotMatch(frame.ariaLabel, /Capybara/)
  }
})
