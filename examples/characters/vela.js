// ZOO/2 {"name":"Vela","color":"#5829b5","species":"axolotl"}
function drawAnimal(p, z) {
  const t = z.t % (200 * p.PI)
  const pulse = p.sin(t * 1.96)
  const hover = p.cos(t * 1.96)
  const glow = p.sin(t * 2.5) + 3 * z.joy
  const rim = 6 + 2 * pulse
  p.push()
  p.translate(0, -hover * 2.2 - z.joy * 3)
  p.rotate(0.043 * p.sin(t * 1.3) + z.gazeX * 0.055)
  p.noStroke()

  // Seven bands of ink trail behind the contracting bell.
  for (let i = 0; i < 7; i++) {
    const u = i / 6
    const x = (u - 0.5) * 46
    const tide = 5.2 * p.sin(t * 2.6 - u * 4) + 2 * z.step * p.sin(t * 7)
    const tip = 31 + 9 * p.sin(u * p.PI) + 3 * p.sin(t * 2 - 4 * u)
    const end = x * 1.03 + tide
    p.fill(229 - 144 * u, 71 + 72 * u, 150 + 100 * u, 125)
    p.beginShape()
    p.vertex(x - 6, -3)
    p.bezierVertex(x - 6 + tide, 16, x - 9 - tide * 2, tip - 4, end, tip)
    p.bezierVertex(end - 9, tip - 5, x + 12 + tide, 20, x + 6, -3)
    p.bezierVertex(x + 7, -16, x - 6, -13, x - 6, -3)
    p.endShape(p.CLOSE)
    p.noFill()
    p.strokeWeight(0.47)
    p.stroke(255, 244, 229, 151)
    p.bezier(x, -3, x + 1 + tide, 16, x - 2 * tide - 7, tip - 3, end, tip)
    p.noStroke()
  }

  // Each transparent section is cut on a different meridian.
  for (let k = 0; k < 18; k++) {
    const u = k / 17
    const bend = (4 + 0.8 * glow) * p.sin(t * 1.8 + 5 * u)
    const x = 15 * (2 * u - 1)
    const spread = 22 - 1.5 * pulse + 5 * p.sin(p.PI * u)
    const y = rim + 6 * p.sin(u * 6 + t * 2)
    const top = -37 + 4 * p.cos(5.7 * u + t * 1.2)
    p.fill(248 - 190 * u, 60 + 126 * u, 104 + 148 * u, 43)
    p.beginShape()
    p.vertex(x * 0.5, top)
    p.bezierVertex(x - 21 + bend, top, x - spread - 10, y + 7, x - spread + 2, y)
    p.bezierVertex(x + bend, y - 11, x + 10, y + 12, x + spread - 1, y + 2)
    p.bezierVertex(x + spread + 7, y - 3, x + 17 - bend, top, x * 0.5, top)
    p.endShape(p.CLOSE)
  }

  p.translate(3 * z.gazeX, -11 + 1.8 * z.gazeY + pulse)
  const blink = p.min(1, p.abs(p.sin(0.86 * t + 1)) * 13)
  for (let j = 0; j < 2; j++) {
    const x = 18 * j - 9
    p.fill(255, 255, 255, 233)
    p.ellipse(x, 0, 8.9, 8.9 * blink + 0.6)
    p.fill(z.color)
    p.circle(x + z.gazeX * 1.8, z.gazeY * 1.8 * blink, 4.9 * blink)
  }
  p.pop()
}
// ZOO:PLAYER
// Paste this file into a p5.js 1.x editor or drop it into Zoo.
const animal = {"name":"Vela","color":"#5829b5","species":"axolotl"}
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
