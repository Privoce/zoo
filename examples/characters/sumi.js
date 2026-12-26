// ZOO/2 {"name":"Sumi","color":"#15151a","species":"cat"}
function drawAnimal(p, z) {
  const t = z.t % (200 * p.PI)
  const sway = p.sin(1.44 * t)
  const roll = p.sin(t * 1.75 + 0.2)
  const flick = 4.3 * p.sin(t * 2.62) + z.joy * 3.6
  p.push()
  p.translate(0, 1.4 * sway - 2 * z.joy)
  p.rotate(0.04 * roll + z.gazeY * 0.05 + z.step * 0.075 * p.sin(7 * t))
  // An ink ribbon. The loops share a shoulder and open like a fan.
  p.noStroke()
  p.fill(z.color)
  for (let i = 0; i < 12; i++) {
    const u = i / 12
    const v = u + 0.052
    const x = -39 + 9 * u * u
    const xx = -39 + 9 * v * v
    const y = -25 + 46 * u + flick * (1 - u)
    const yy = -25 + 46 * v + flick * (1 - v)
    p.beginShape()
    p.vertex(x, y)
    p.bezierVertex(-24 + sway * 4 + 7 * u, 12 + 19 * u, -11 + 5 * roll, -43 + 83 * u, 15, -33 + 61 * u)
    p.bezierVertex(28, -29 + 60 * u, 16, -19 + 43 * v, 15, -33 + 61 * v)
    p.bezierVertex(-11 + 5 * roll, -43 + 83 * v, -24 + sway * 4 + 7 * v, 12 + 19 * v, xx, yy)
    p.bezierVertex(xx - 1.2, yy - 1, x - 0.9, y - 1, x, y)
    p.endShape(p.CLOSE)
  }

  // The ink pools at the leading edge.
  p.beginShape()
  p.vertex(15, -33)
  p.bezierVertex(41, -30, 50, 10, 24, 24)
  p.bezierVertex(12, 31, 0, 32, -7, 27)
  p.bezierVertex(-20, 18, 2, 3, 0, -11)
  p.bezierVertex(-1, -20, 1, -35, 15, -33)
  p.endShape(p.CLOSE)

  p.translate(18 + 2 * z.gazeX, -5 + 1.9 * z.gazeY)
  const blink = p.min(1, 15 * p.abs(p.sin(t * 0.78 + 0.7)))
  for (let j = 0; j < 2; j++) {
    const x = 15 * j - 7.5
    p.fill(255)
    p.ellipse(x, 0, 10.7, 10.7 * blink + 0.45)
    p.fill(z.color)
    p.circle(x + z.gazeX * 2, z.gazeY * blink * 2, 5.5 * blink)
  }
  p.pop()
}
// ZOO:PLAYER
// Paste this file into a p5.js 1.x editor or drop it into Zoo.
let impulse = -5
function setup() { createCanvas(600, 600); frameRate(45) }
function mousePressed() { impulse = millis() / 1000 }
function draw() {
  const t = millis() / 1000
  const d = min(width, height) * 0.62
  const cx = width / 2, cy = height * 0.46
  const z = { t, color: "#15151a", step: 0,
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
  text("Sumi", cx, cy + d * 0.58 + 18)
}
