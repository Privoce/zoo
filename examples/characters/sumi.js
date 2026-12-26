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
const animal = {"name":"Sumi","color":"#15151a","species":"cat"}
const gazeFor = function gazeFor(pet, dx, dy, size, t) {
  let seed = 0
  for (const ch of pet.species + ':' + pet.name) seed = (seed * 31 + ch.codePointAt(0)) % 65521
  const sensitivity = seed / 65521
  const phase = (seed % 251) * ((2 * Math.PI) / 251)
  const idleX = 0.38 * Math.sin(phase + t * (0.31 + 0.18 * sensitivity))
  const idleY = 0.19 * Math.cos(2 * phase + t * 0.37)

  // Full attention on the animal. Beyond its edge, fade to its own gaze.
  const edge = size * 0.5
  const range = Math.min(size, 240) * (0.55 + 0.85 * sensitivity)
  const distance = Number.isFinite(dx) && Number.isFinite(dy) ? Math.hypot(dx, dy) : Infinity
  if (distance >= edge + range) return { x: idleX, y: idleY, attention: 0 }
  const u = Math.max(0, (distance - edge) / range)
  const attention = 1 - u * u * (3 - 2 * u)
  const length = Math.hypot(distance, size * 0.22)
  return {
    x: idleX + (dx / length - idleX) * attention,
    y: idleY + (dy / length - idleY) * attention,
    attention,
  }
}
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
  noStroke()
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
