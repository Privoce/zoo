import { gazeFor, portrait } from './animals.js'
import { compileCharacter, sketchMotion } from './character.js'

// Artist source ends here. Zoo ignores the standalone player's JavaScript.
export const playerMarker = '// ZOO:PLAYER'

function artistEdition({ name, species, color, sketch }) {
  const { motion } = compileCharacter(sketch)
  const animate = motion ? `  animateSketch(window, z, ${JSON.stringify(motion)})\n` : ''
  const data = JSON.stringify({ name, color, species })
  return `// ZOO/2 ${data}
${sketch}
${playerMarker}
// Paste this file into a p5.js 1.x editor or drop it into Zoo.
const animal = ${data}
const gazeFor = ${gazeFor.toString()}${motion ? '\nconst animateSketch = ' + sketchMotion.toString() : ''}
let impulse = -5
function setup() {
  createCanvas(600, 600).elt.setAttribute('aria-label', animal.name)
  frameRate(45)
}
function mousePressed() { impulse = millis() / 1000 }
function draw() {
  const t = millis() / 1000
  const d = min(width, height) * 0.62
  const cx = width / 2, cy = height * 0.46
  const inside = mouseX > 0 && mouseX < width && mouseY > 0 && mouseY < height
  const gaze = gazeFor(animal, inside ? mouseX - cx : null, inside ? mouseY - cy : null, d, t)
  const z = { t, color: animal.color, step: 0,
    gazeX: gaze.x, gazeY: gaze.y,
    joy: max(0, 1 - (t - impulse) / 1.05) }
  background('#f6f5ef')
  push()
  translate(cx, cy)
  scale(d / 100)
${animate}  noStroke()
  fill(z.color)
  drawAnimal(window, z)
  pop()
  if (gaze.attention < 1) return
  noStroke()
  fill('#171715')
  textAlign(CENTER)
  textFont('monospace')
  textSize(16)
  text(animal.name, cx, cy + d * 0.58 + 18)
}
`
}

// The homepage and exported p5.js sketches run this same player. Keep each
// animal's press independent when several sketches share a canvas.
export function residentSketch(p, animal) {
  const diameter = 260
  let impulse = -5
  function press() {
    impulse = p.millis() / 1000
  }
  function draw(cx, cy, d = diameter, pointer = p, t = p.millis() / 1000) {
    const { mouseX, mouseY } = pointer
    const inside = mouseX > 0 && mouseX < p.width && mouseY > 0 && mouseY < p.height
    const gaze = gazeFor(animal, inside ? mouseX - cx : null, inside ? mouseY - cy : null, d, t)
    portrait(p, animal, cx, cy, d, t, gaze, Math.max(0, 1 - (t - impulse) / 1.12))
    if (gaze.attention < 1) return
    p.noStroke()
    p.fill('#1c1b18')
    p.textSize(16)
    p.textFont('monospace')
    p.textAlign(p.CENTER)
    p.text(animal.name, cx, cy + d * 0.58 + 20)
  }
  return { diameter, fps: 40, press, draw }
}

export function edition(animals) {
  if (animals[0]?.sketch) return artistEdition(animals[0])
  const data = JSON.stringify(animals.map(({ name, species, color }) => ({ name, color, species, level: 1 })))
  return `// ZOO/1 ${data}
// ZOO / p5.js
const residents = ${data}
const gazeFor = ${gazeFor.toString()}
const player = residentSketch(window, residents[0])
function setup(){
  createCanvas(800,600).elt.setAttribute('aria-label', residents[0].name)
  frameRate(player.fps)
}
function mousePressed(){ player.press() }
function draw(){
  background('#f6f5ee')
  player.draw(width/2, height*.47)
}
${residentSketch.toString()}
${portrait.toString()}
`
}
