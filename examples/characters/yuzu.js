// ZOO/2 {"name":"Yuzu","color":"#ff962f","species":"cat"}
function drawAnimal(p, z) {
  const t = z.t % (200 * p.PI)
  const breath = p.sin(t * 0.95)
  const walk = z.step * p.sin(5 * t)
  // A small ear flick once per cycle, independent of the resting head.
  const twitch = p.pow(p.max(0, p.cos(0.7 * t + 2)), 24)
  const left = 1.5 * twitch - 1.4 * z.joy
  const right = 0.45 * p.sin(t + 1) - 1.4 * z.joy
  p.push()
  p.translate(0, 2 - 1.2 * z.joy - 0.6 * p.abs(walk))
  p.rotate(0.015 * walk)
  p.scale(1 + 0.004 * breath, 1 + 0.007 * breath)

  // One soft contour, repeated faintly around the edges.
  p.noStroke()
  for (let i = 0; i < 3; i++) {
    const h = 2 - i
    const drift = 0.45 * p.sin(0.85 * t + h * 2)
    p.push()
    p.scale(1 + h * (0.078 + 0.005 * breath))
    if (h > 0) p.fill(255, 150, 47, 48 - h * 14)
    else p.fill(z.color)
    p.beginShape()
    p.vertex(-16, -32)
    p.bezierVertex(-36, -48 + left, -39, -50 + left, -39, -16)
    p.bezierVertex(-54, 13 + drift, -40, 35.5, 0, 35.5 + drift)
    p.bezierVertex(40, 35.5, 54, 13 - drift, 39, -16)
    p.bezierVertex(39, -50 + right, 36, -48 + right, 16, -32)
    p.bezierVertex(6, -35.5 + drift, -6, -35.5 + drift, -16, -32)
    p.endShape(p.CLOSE)
    p.pop()
  }

  // Follow the moving edge of the crown with soft ginger markings.
  const sway = 0.45 * p.sin(0.85 * t)
  p.fill('#e88024')
  for (let k = 0; k < 3; k++) {
    const s = k - 1
    const start = 0.5 - 0.32 * s
    const width = k === 1 ? 0.115 : 0.092
    p.beginShape()
    for (let a = 0; a < 7; a++) {
      const u = start + width * (a / 3 - 1)
      p.vertex(16 - 30*u - 6*u*u + 4*u*u*u, -32 + 3*u*(1-u)*(sway - 3.5))
    }
    const reach = k === 1 ? -19 : -23
    p.bezierVertex(10.4*s - 3, reach - 5, 9*s - 2.2, reach, 9*s, reach)
    p.bezierVertex(9*s + 2.2, reach, 10.4*s + 3, reach - 5, 10.4*s + width*32, -33 + 0.5*sway)
    p.endShape(p.CLOSE)
  }
  for (let j = 0; j < 2; j++) {
    const side = 2*j - 1
    p.push()
    p.scale(side, 1)
    const driftY = -side * sway
    p.beginShape()
    p.vertex(39.9, -14.2 + 0.06*driftY)
    p.quadraticVertex(41.5, -11, 42.5, -7.5 + 0.24*driftY)
    p.bezierVertex(28, -5, 24, -10, 39.9, -14.2 + 0.06*driftY)
    p.endShape(p.CLOSE)
    p.beginShape()
    p.vertex(43.6, -4 + 0.31*driftY)
    p.quadraticVertex(44.3, -1, 44.6, 1.5 + 0.39*driftY)
    p.bezierVertex(32, 2.5, 30, -2, 43.6, -4 + 0.31*driftY)
    p.endShape(p.CLOSE)
    p.pop()
  }

  const blink = p.min(1, 14 * p.abs(p.sin(0.76 * t + 1)))
  p.translate(3.2 * z.gazeX, 4 + 2.5 * z.gazeY)
  for (let j = 0; j < 2; j++) {
    const s = j * 2 - 1
    const x = 16 * s
    p.noFill()
    p.stroke('#161619')
    p.strokeWeight(1.35)
    p.line(31 * s, 4, 44 * s, 2)
    p.line(31 * s, 8, 43 * s, 11)
    if (z.joy > 0.32 || blink < 0.24) {
      p.strokeWeight(1.9)
      p.bezier(x - 5, 1, x - 2.6, -4.5, x + 2.6, -4.5, x + 5, 1)
    } else {
      p.noStroke()
      p.fill(255)
      p.ellipse(x, 0, 13.4, 13.4 * blink)
      p.fill('#161619')
      p.ellipse(x + 2.3 * z.gazeX, 2.3 * z.gazeY * blink, 7.4, 7.4 * blink)
    }
  }
  p.noFill()
  p.stroke('#161619')
  p.strokeWeight(1.65)
  const y = 10 - 1.8 * z.joy
  p.bezier(-6.6, y, -5.8, 14, -1, 14, 0, 10)
  p.bezier(0, 10, 1, 14, 5.8, 14, 6.6, y)
  p.pop()
}
// ZOO:PLAYER
// Paste this file into a p5.js 1.x editor or drop it into Zoo.
const animal = {"name":"Yuzu","color":"#ff962f","species":"cat"}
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
