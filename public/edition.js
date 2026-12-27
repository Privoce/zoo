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

export function edition(animals) {
  if (animals[0]?.sketch) return artistEdition(animals[0])
  const data = JSON.stringify(animals.map(({ name, species, color }) => ({ name, color, species, level: 1 })))
  return `// ZOO/1 ${data}
// ZOO / p5.js
const residents = ${data}
const gazeFor = ${gazeFor.toString()}
let impulse = -5
function setup(){
  createCanvas(800,600).elt.setAttribute('aria-label', residents[0].name)
  frameRate(40)
}
function mousePressed(){ impulse = millis()/1000 }
function draw(){
  const t=millis()/1000
  background('#f6f5ee')
  const a=residents[0], cx=width/2, cy=height*.47, d=260
  const inside = mouseX > 0 && mouseX < width && mouseY > 0 && mouseY < height
  const gaze = gazeFor(a, inside ? mouseX - cx : null, inside ? mouseY - cy : null, d, t)
  portrait(window,a,cx,cy,d,t,gaze,max(0,1-(t-impulse)/1.12))
  if (gaze.attention < 1) return
  noStroke();fill('#1c1b18');textSize(16);textFont('monospace');textAlign(CENTER)
  text(a.name,cx,cy+d*.58+20)
}
${portrait.toString()}
`
}
