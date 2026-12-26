import { portrait } from './animals.js'

// The data header is the only part read by another Zoo.
export function edition(animals) {
  const data = JSON.stringify(animals.map(({ name, species, color, level }) => ({ name, color, species, level })))
  return `// ZOO/1 ${data}
// ZOO / p5.js. Move the pointer. Press to excite the forms. S saves a print.
const residents = ${data}
let impulse = -5
function setup(){ createCanvas(800,600); frameRate(40) }
function mousePressed(){ impulse = millis()/1000 }
function keyPressed(){ if(key==='s' || key==='S') saveCanvas('zoo','png') }
function draw(){
  const t=millis()/1000
  background('#f6f5ee')
  residents.forEach((a,i)=>{
    const cx=width*(residents.length===1?.5:(.28+.44*i)), cy=height*.46
    const d=residents.length===1?310:213
    push()
    translate(cx,cy)
    for(let j=0;j<19;j++){
      noFill(); stroke(42,40,33,38);strokeWeight(.55)
      beginShape()
      for(let v=0;v<TWO_PI;v+=.047){
        let r=d*(.73+j*.013+.056*cos(3*v+t*.25+j*.105)+.042*cos(v*2-t*.35))
        vertex(cos(v)*r,sin(v)*r*.77)
      }
      endShape(CLOSE)
    }
    pop()
    portrait(drawingContext,a,cx,cy,d,t,(mouseX-cx)/150,(mouseY-cy)/150,max(0,1-(t-impulse)/1.12))
    noStroke();fill('#1c1b18');textSize(16);textFont('monospace');textAlign(CENTER)
    text(a.name,cx,height-43)
  })
}
${portrait.toString()}
`
}
