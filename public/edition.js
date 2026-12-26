import { portrait } from './animals.js'

// The data header is the only part read by another Zoo.
export function edition(animals) {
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
  portrait(drawingContext,a,cx,cy,d,t,(mouseX-cx)/150,(mouseY-cy)/150,max(0,1-(t-impulse)/1.12))
  noStroke();fill('#1c1b18');textSize(16);textFont('monospace');textAlign(CENTER)
  text(a.name,cx,cy+d*.58+20)
}
${portrait.toString()}
`
}
