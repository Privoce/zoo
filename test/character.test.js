import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compileCharacter, paintCharacter } from '../public/character.js'
import { readAnimals } from '../public/client.js'
import { galleryIds, starterAnimal } from '../public/starter.js'
import { edition, playerMarker } from '../public/edition.js'

const math = {
  sin: Math.sin,
  cos: Math.cos,
  min: Math.min,
  max: Math.max,
  abs: Math.abs,
  pow: Math.pow,
  CLOSE: 'close',
}
const context = { t: 2, joy: 0, step: 0, gazeX: 0, gazeY: 0, color: '#ff3388' }
const wrap = (body) => 'function drawAnimal(p, z) { ' + body + ' }'

test('artist examples round trip, animate independently and exclude player code from Zoo', async () => {
  for (const name of galleryIds) {
    const original = readFileSync('examples/characters/' + name + '.js', 'utf8')
    const [pet] = await readAnimals(new Blob([original + '\nthrow Error("must not run")']))
    assert.equal(pet.name.toLowerCase(), name)
    assert.equal(edition([pet]), original)
    if (name === 'milo') {
      assert.deepEqual(pet, { ...starterAnimal, level: 1 })
      continue
    }
    assert.ok(!pet.sketch.includes(playerMarker))
    const draw = compileCharacter(pet.sketch)
    const one = draw(math, context)
    assert.ok(one.length > 20 && one.length <= 400)
    assert.notDeepEqual(draw(math, { ...context, t: 4 }), one)
    assert.notDeepEqual(draw(math, { ...context, gazeX: 1 }), one)
    assert.notDeepEqual(draw(math, { ...context, joy: 1 }), one)
    assert.deepEqual(draw(math, context), one)
  }
})

test('a hand-authored ZOO/2 file needs no setup or player; only the drawing travels', async () => {
  const header = '// ZOO/2 {"name":"Aster","color":"#550011","species":"fox"}'
  const source = wrap('let x = 0; for (let i=0; i<4; i++) { x += i; if(i>1) p.circle(x, 0, 12) }')
  const [pet] = await readAnimals(new Blob([header + '\r\n' + source]))
  assert.equal(pet.sketch, source)
  assert.deepEqual(compileCharacter(source)(math, context), [
    ['circle', [3, 0, 12]],
    ['circle', [6, 0, 12]],
  ])
  assert.doesNotMatch(edition([{ ...pet, ability: 'private', local: 'private' }]), /private/)
  await assert.rejects(readAnimals(new Blob([header + '\n' + wrap('p.createCanvas(100,100)')])), /drawAnimal/)
})

test('only bounded p5 calls, local numbers and frame inputs can reach the renderer', () => {
  for (const body of [
    'window.name="X"',
    'return document',
    'p["circle"](0,0,4)',
    'p.createCanvas(1,1)',
    'p.background(0)',
    'p.loadImage(z.color)',
    'p.clear()',
    'p.drawingContext.save()',
    'fetch("https://example.org")',
    'p.fill(z.email)',
    'let i = p.constructor',
    'p.pop()',
    'p.push()',
    'while(true) {}',
    'for(let i=0;i<128;i++){i-=1}',
    'for(let i=0;i<64;i++){for(let j=0;j<64;j++){p.point(i,j)}}',
    'for(let i=0;i<101;i++){p.noFill();p.stroke(1);p.strokeWeight(1);p.point(i,i)}',
    'const s = "#abcdef"; p.fill(s)',
    'const p = 1',
    'let v=1;v.foo=2',
  ])
    assert.throws(() => compileCharacter(wrap(body + ';p.circle(0,0,1)')), undefined, body)
  for (const source of [
    'function drawAnimal(p,z) {}',
    wrap('p.circle(0,0,10)') + '\nsetup()',
    wrap('p.circle(0,0,10)') + ' '.repeat(8192),
  ])
    assert.throws(() => compileCharacter(source))
  const bad = compileCharacter(wrap('p.circle(0,0,1 / z.gazeX)'))
  assert.throws(() => bad(math, context))
})

test('drawing is clipped and restores the shared p5 transform stack on failure', () => {
  let depth = 0,
    clips = 0
  const p = {
    drawingContext: {
      beginPath() {},
      rect() {},
      clip() {
        clips++
      },
    },
    noStroke() {},
    fill() {},
    push() {
      depth++
    },
    pop() {
      depth--
    },
    translate() {},
    scale() {},
    circle() {
      throw Error('test renderer')
    },
  }
  const pet = { color: context.color, sketch: wrap('p.push();p.circle(0,0,10);p.pop()') }
  assert.throws(() => paintCharacter(p, pet, 0, 0, 100, 0, 0, 0, 0, 0), /test renderer/)
  assert.equal(clips, 1)
  assert.equal(depth, 0)
})
