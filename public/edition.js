import { portrait } from './animals.js'
import { compileCharacter } from './character.js'

// Artist source ends here. Zoo ignores the standalone player's JavaScript.
export const playerMarker = '// ZOO:PLAYER'

function artistEdition({ name, species, color, sketch }) {
  compileCharacter(sketch)
  return `// ZOO/2 ${JSON.stringify({ name, color, species })}
${sketch}
${playerMarker}
// Paste this file into a p5.js 1.x editor or drop it into Zoo.
let impulse = -5
function setup() { createCanvas(600, 600); frameRate(45) }
function mousePressed() { impulse = millis() / 1000 }
function draw() {
  const t = millis() / 1000
  const d = min(width, height) * 0.62
  const cx = width / 2, cy = height * 0.46
  const z = { t, color: ${JSON.stringify(color)}, step: 0,
    gazeX: constrain((mouseX - cx) / (d * 0.55), -1, 1),
    gazeY: constrain((mouseY - cy) / (d * 0.55), -1, 1),
    joy: max(0, 1 - (t - impulse) / 1.05) }
  background('#f6f5ef')
  push()
  translate(cx, cy)
  scale(d / 100)
  noStroke()
  fill(z.color)
  drawAnimal(window, z)
  pop()
  noStroke()
  fill('#171715')
  textAlign(CENTER)
  textFont('monospace')
  textSize(16)
  text(${JSON.stringify(name)}, cx, cy + d * 0.58 + 18)
}
`
}

export function edition(animals) {
  if (animals[0]?.sketch) return artistEdition(animals[0])
  const data = JSON.stringify(animals.map(({ name, species, color }) => ({ name, color, species, level: 1 })))
  return `// ZOO/1 ${data}
// ZOO / p5.js
const residents = ${data}
let impulse = -5
function setup(){ createCanvas(800,600); frameRate(40) }
function mousePressed(){ impulse = millis()/1000 }
function draw(){
  const t=millis()/1000
  background('#f6f5ee')
  const a=residents[0], cx=width/2, cy=height*.47, d=260
  portrait(window,a,cx,cy,d,t,(mouseX-cx)/150,(mouseY-cy)/150,max(0,1-(t-impulse)/1.12))
  noStroke();fill('#1c1b18');textSize(16);textFont('monospace');textAlign(CENTER)
  text(a.name,cx,cy+d*.58+20)
}
${portrait.toString()}
`
}
