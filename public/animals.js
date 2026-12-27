import { paintCharacter } from './character.js'
// Each edition ships the same drawing function and only requires p5.js.
// A continuous membrane, optical afterimages and a face at rest. The name seeds
// motion, rather than storing or transmitting the animation frame by frame.
export const species = {
  capybara: ['水豚', '#d9975e', 'Capybara'],
  cat: ['猫', '#8297b1', 'Cat'],
  dog: ['狗', '#eeaa2d', 'Dog'],
  orangutan: ['红毛猩猩', '#d5552c', 'Orangutan'],
  flamingo: ['火烈鸟', '#f681b7', 'Flamingo'],
  deer: ['短尾鹿', '#a66641', 'Deer'],
  rabbit: ['兔子', '#b6a0ef', 'Rabbit'],
  fox: ['狐狸', '#fa6c28', 'Fox'],
  frog: ['青蛙', '#a6c944', 'Frog'],
  penguin: ['企鹅', '#23242a', 'Penguin'],
  panda: ['熊猫', '#c0c2b9', 'Panda'],
  axolotl: ['六角恐龙', '#ef7bb3', 'Axolotl'],
}

// Measure an outbound stroke and a return along roughly the same line.
// Keeping the tip through tiny movements makes slow strokes work too.
export function pettingGesture() {
  let start,
    tip,
    last,
    ready = 0
  return (id, x, y, size, now) => {
    const point = { id, x, y }
    const reset = id == null || id !== start?.id || now - last > 900
    last = now
    if (reset) {
      start = tip = point
      return false
    }
    const min = Math.max(7, Math.min(26, size * 0.16))
    const dx = tip.x - start.x,
      dy = tip.y - start.y
    const rx = x - tip.x,
      ry = y - tip.y
    const length = Math.hypot(dx, dy)
    const dot = dx * rx + dy * ry
    if (length < min || dot >= 0) {
      tip = point
      return false
    }
    const back = Math.hypot(rx, ry)
    if (back < min) return false
    start = tip
    tip = point
    if (dot > -0.65 * length * back || now < ready) return false
    ready = now + 1000
    return true
  }
}

// Serialized into standalone sketches as well as used by the shared canvas.
// Name and species travel with a drawing, unlike its slot or local ID.
export function gazeFor(pet, dx, dy, size, t) {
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

export function portrait(p, pet, x, y, D, t, gaze = {}, joy = 0, step = 0, amount = 1) {
  const { x: gazeX = 0, y: gazeY = 0, attention = 0 } = gaze
  if (pet.sketch) {
    try {
      // The file:// copy runs in global p5 mode. It receives the same painter via window.
      const custom = typeof paintCharacter === 'function' ? paintCharacter : p.zooPaint
      if (custom?.(p, pet, x, y, D, t, gazeX, gazeY, joy, step)) return
    } catch {
      // A failed frame affects only this character. Its template stays usable.
    }
  }
  const c = p.drawingContext
  const s = pet.species,
    ink = pet.color
  const { sin, cos, PI, tanh, abs } = Math,
    tau = PI * 2
  let ph = 0
  for (const ch of pet.name) ph = (ph * 13 + ch.codePointAt(0)) % 557
  const a = ph * 0.084,
    time = t * (0.82 + (ph % 23) * 0.016),
    q = time + a
  const gl = tanh(gazeX),
    gt = tanh(gazeY)
  const beat = sin(q * 2.22),
    lift = abs(sin(t * 8.6)) * step
  const rgb = ink.match(/[0-9a-f]{2}/gi).map((v) => parseInt(v, 16))
  const deep = 'rgb(' + rgb.map((v) => Math.round(v * 0.69)).join(',') + ')'
  const black = '#141416',
    light = rgb.reduce((n, v) => n + v, 0) > 656
  const dark = rgb.reduce((n, v) => n + v, 0) < 205
  const face = dark ? '#fff' : black
  function disk(x, y, rx, ry, col, angle = 0) {
    c.fillStyle = col
    c.beginPath()
    c.ellipse(x, y, rx, ry, angle, 0, tau)
    c.fill()
  }
  function stroke(d, w, col) {
    c.lineCap = c.lineJoin = 'round'
    c.lineWidth = w
    c.strokeStyle = col
    c.stroke(new Path2D(d))
  }
  function both(fn) {
    for (const k of [-1, 1]) {
      c.save()
      c.scale(k, 1)
      fn(k)
      c.restore()
    }
  }
  // A coat edit must keep the same silhouette, eyes and paws. Custom p5
  // drawings have already been handled above, independently of the template.
  if (s === 'cat') {
    const blue = ink.toLowerCase() === '#8297b1'
    const pawShadow = blue ? '#627893' : deep
    const paw = blue ? '#a4b6ca' : 'rgb(' + rgb.map((v) => Math.round(v + (255 - v) * 0.28)).join(',') + ')'
    // A slow breath and small local movements keep the head steady at rest.
    const breath = sin(q * 1.04)
    const turn = gl * (0.22 + 0.78 * attention)
    const size = (D / 100) * (1 + 0.006 * breath + 0.012 * joy)
    c.save()
    c.translate(x, y - D * (0.01 * lift + 0.012 * joy))
    c.rotate(0.024 * gl * attention)
    c.scale(size, size)

    // One outline flows from the ear tips into the broad, rounded cheeks.
    const crown = -39 + 0.4 * breath
    const cheek = 49 + 0.45 * sin(q * 0.78)
    const ear = (k) => -46 + 0.55 * sin(q * 0.93 + k) - joy * 2
    const head = new Path2D(
      `M0 ${crown}
       Q12 ${crown} 21 -35
       C26 -40 31 ${ear(1)} 33 ${ear(1)}
       Q37 ${ear(1)} 39 -20
       C46 -11 48 -2 47 6
       C${cheek + 6} 23 38 38 0 38
       C-38 38 ${-cheek - 6} 23 -47 6
       C-48 -2 -46 -11 -39 -20
       Q-37 ${ear(-1)} -33 ${ear(-1)}
       C-31 ${ear(-1)} -26 -40 -21 -35
       Q-12 ${crown} 0 ${crown}Z`,
    )
    c.fillStyle = ink
    for (let i = amount ? 2 : 0; i > 0; i--) {
      c.save()
      const drift = 0.007 * sin(q * 0.72 + i * 2)
      c.scale(1 + i * 0.085 + drift, 1 + i * 0.085 - drift)
      c.globalAlpha *= i === 1 ? 0.16 : 0.08
      c.fill(head)
      c.restore()
    }
    c.fill(head)
    const graphite = '#172339'
    both((k) => {
      c.fillStyle = blue ? '#5e7490' : deep
      c.fill(new Path2D(`M26 -33 Q31 ${ear(k) + 4} 33 ${ear(k) + 6} Q35 -35 35 -26 Q31 -31 26 -33Z`))
    })

    c.save()
    c.translate(14 * turn, 5 + gt * 5)
    const blink = Math.min(1, abs(((t + a) % 4.6) - 2.3) / 0.12)
    const open = Math.max(0, 1 - joy * 2) * blink
    const focus = Math.max(0, Math.min(1, (attention - 0.15) * 6, (0.92 - attention) / 0.26))
    both((k) => {
      c.translate(18 - 2 * k * turn, 0)
      if (open < 0.21) {
        stroke('M-8 1 C-5 -4 4 -5 8 -1', 1.68, graphite)
      } else {
        c.scale(1, open)
        // Tilt the upper lid by moving its highest point outward. The eye
        // keeps its full width and height, and the pupil stays the same size.
        c.fillStyle = '#ffc064'
        c.beginPath()
        c.ellipse(0, 0, 6.25, 6.4, 0, 0, PI)
        c.bezierCurveTo(-6.25, -3.54 + 3.25 * focus, -3.45 + 1.95 * focus, -6.4, 2.8 * focus, -6.4)
        c.bezierCurveTo(3.45 + 1.75 * focus, -6.4, 6.25, -3.54, 6.25, 0)
        c.closePath()
        c.fill()
        if (focus > 0) {
          c.clip()
          c.strokeStyle = graphite
          c.lineWidth = focus
          c.stroke()
        }
        disk(k * gl * 2.15, gt * 2, 4.35, 4.8, graphite)
        disk(k * (gl * 2.15 - 1.3), gt * 2 - 1.8, 0.94, 0.94, '#fffdf3')
      }
    })
    c.translate(3 * turn, 4.6)
    const muzzle = dark ? '#fffdf3' : graphite
    c.fillStyle = muzzle
    c.fill(new Path2D('M-3.25 0 Q0 -1.1 3.25 0 C4.4 1.4 1.2 4.5 0 4.5 C-1.2 4.5 -4.4 1.4 -3.25 0Z'))
    stroke('M0 4 V5.8', 1.18, muzzle)
    both((k) => {
      c.scale(1 - 0.22 * k * turn, 1)
      stroke('M0 5.8 C0.65 8.05 3.25 8.85 5.4 7.45', 1.25, muzzle)
    })
    c.restore()

    // Two paws tucked under the cheeks. Petting lifts one before the other.
    both((k) => {
      c.translate(23 + 3 * k * turn, 35 + 0.35 * k * breath - joy * (4 + 1.5 * sin(4 * t + k)))
      c.rotate(-0.18 - 0.08 * k * joy)
      disk(0, -0.7, 10.8, 9.1, pawShadow)
      disk(0, 0.8, 10.5, 8.8, paw)
      stroke('M-2 -7.5 Q-3 -5.4 -2.5 -3.5', 1.15, pawShadow)
    })
    c.restore()
    return
  }
  if (s === 'capybara') {
    // Privoce/avo · blob. Retain the name/variant seed, breathing, layered
    // p5 noise and gaze of an Avo. Sculpt the curve as a single closed form.
    const variant = 61
    const key = pet.name + '#' + variant
    let seed = 2166136261
    for (let i = 0; i < key.length; i++) seed = Math.imul(seed ^ key.charCodeAt(i), 16777619)
    seed >>>= 0
    const offset = (seed % 1000) / 10
    const squish = 0.85 + ((seed >>> 6) % 30) / 100
    const gap = 50 * (0.3 + ((seed >>> 9) % 14) / 100)
    const pupil = 4.85 + ((seed >>> 12) % 8) * 0.125
    const breath = sin(t * 1.4 + offset)
    const scale = (D / 100) * (1 + 0.02 * breath + 0.064 * joy)
    const wobble = step * 0.045 * sin(t * 8.6) + joy * 0.038 * sin(t * 12)
    const idle = gazeX === 0 && gazeY === 0
    const reach = 4.5 / Math.max(1, Math.hypot(gl, gt))
    const lx = idle ? cos(t * 0.6 + offset) * 2 : reach * gl
    const ly = idle ? sin(t * 0.45 + offset) * 1.5 : reach * gt
    c.save()
    c.translate(x + D * 0.032 * gl, y + D * (0.023 * gt - 0.035 * lift - 0.035 * joy))
    c.scale(scale * (1 + wobble), scale * (1 - wobble))
    c.rotate(0.042 * gl + 0.022 * sin(t * 0.93 + offset) + wobble * 0.65)
    for (let layer = amount > 0 ? 2 : 0; layer >= 0; layer--) {
      const phase = t * 0.35 + 3 * layer
      const drift = (n) => (p.noise(offset + n, phase) - 0.5) * (6 + joy * 5)
      const u = drift(0),
        v = drift(1),
        w = drift(2)
      const crown = -37.5 + u
      const base = 41.5 + w
      const peakL = crown - 7.5 + v * 0.55 - 1.5 * joy
      const peakR = crown - 7.5 - v * 0.55 - 1.5 * joy
      c.save()
      c.scale((1 + layer * 0.1) * squish, 1 + layer * 0.1)
      c.globalAlpha *= layer === 0 ? 1 : 0.16 - layer * 0.04
      c.fillStyle = ink
      c.fill(
        new Path2D(
          `M0 ${crown}
         Q12 ${crown} 20 ${crown + 3}
         C22 ${peakR + 4} 24 ${peakR} 29 ${peakR}
         C36 ${peakR} 39 ${crown + 2} 34 ${crown + 10}
         C41 -20 ${47 + u} -7 ${48 + v} 4
         C${54 + v} 32 ${33 + w} ${base} 0 ${base}
         C${-31 + u} ${base} ${-56 + w} 32 ${-48 + v} 3
         C${-47 + w} -7 -41 -20 -34 ${crown + 10}
         C-39 ${crown + 2} -36 ${peakL} -29 ${peakL}
         C-24 ${peakL} -22 ${peakL + 4} -20 ${crown + 3}
         Q-12 ${crown} 0 ${crown} Z`,
        ),
      )
      c.restore()
    }
    // When undisturbed, let every other blink settle into a long, soft close.
    const cycle = (t + offset + 4.7) % 9.4
    const blink = Math.min(1, abs((cycle % 4.7) - 2.35) / 0.105)
    const pause = (1.42 - abs(cycle - 3.45)) / 0.32
    const rest = Math.max(0, Math.min(1, pause, (0.55 - attention) / 0.4, 1 - joy * 4))
    const open = Math.min(blink, 1 - rest * rest * (3 - 2 * rest))
    const espresso = dark ? '#fffbef' : '#321a16'
    both((k) => {
      c.translate(gap + k * lx, -4 + ly)
      if (joy > 0.43) stroke('M-4.1 1 Q0 -3.6 4.1 1', 1.9, espresso)
      else if (open <= 0.25) {
        // A shallow crescent with rounded tips and more weight in the middle.
        c.scale(0.84, 0.84)
        c.fillStyle = espresso
        c.fill(
          new Path2D(
            'M-6 -1.4 Q-5.8 -2.6 -4.5 -1.8 C-2 0.1 2 0.1 4.5 -1.8 Q5.8 -2.6 6 -1.4 ' +
              'C6.3 0.3 3.4 2.1 0 2.1 C-3.4 2.1 -6.3 0.3 -6 -1.4Z',
          ),
        )
      } else {
        const px = k * lx * 0.46
        const py = ly * 0.36 * open
        disk(px, py, pupil, pupil * 0.94 * open, '#000')
        // A tilted glint follows the pupil and flattens with the blink.
        c.translate(px, py)
        c.scale(1, open)
        c.rotate(0.32)
        disk(0, -pupil * 0.42, pupil * 0.37, pupil * 0.15, '#fff')
      }
    })
    c.translate(lx * 0.54, 14 + ly * 0.34)
    c.fillStyle = espresso
    c.fill(new Path2D('M0 0 C6.3 0 3.2 4.3 0 5 C-3.2 4.3 -6.3 0 0 0Z'))
    const lip = 12.6 - joy * 3.8
    stroke(`M-8 ${lip} Q-1 13.5 0 4 Q1 13.5 8 ${lip}`, 1.46, espresso)
    c.restore()
    return
  }
  const ex = sin(1.4 * q) * 0.035 + joy * 0.05
  const mobile = sin(2.3 * q) * 0.03
  const wid = s === 'rabbit' ? 0.82 : s === 'frog' ? 1.17 : s === 'flamingo' ? 0.92 : 1
  // Polar harmonics give every body a distinct shifting edge.
  function tissue(size, offset, opacity) {
    c.save()
    c.beginPath()
    c.globalAlpha *= opacity
    for (let i = 0; i <= 96; i++) {
      const u = (i * tau) / 96
      let r =
        45 *
        size *
        (1 + 0.051 * cos(3 * u + q * 0.61 + offset) + 0.026 * sin(5 * u - q * 0.77) + 0.029 * sin(2 * u + q))
      if (s === 'orangutan') r *= 1 + 0.042 * sin(9 * u + time)
      const xx = cos(u) * r * wid,
        yy = sin(u) * r * (1 + ex)
      c.lineTo(xx, yy)
    }
    c.closePath()
    c.fillStyle = ink
    c.fill()
    c.restore()
  }
  c.save()
  c.translate(x, y - D * (0.035 * lift + 0.04 * joy))
  c.scale(D / 100, D / 100)
  c.rotate(0.035 * beat + 0.05 * gl + 0.045 * step * sin(t * 8.6))
  c.translate(3.5 * gl, 2 * gt)
  const pop = joy * sin(t * 17)
  c.scale(1 - mobile + 0.047 * pop, 1 + mobile - 0.04 * pop)
  const ring = s === 'frog' || s === 'orangutan' || s === 'axolotl'
  if (amount > 0 && ring) {
    c.save()
    const m = 12
    for (let i = 0; i < m; i++) {
      const u = (i * tau) / m + q * 0.26,
        v = 63 + 4 * sin(3 * u + time)
      const r = 1.45 + 2 * (1 + cos(u * 3 + q))
      c.globalAlpha = 0.38 + 0.57 * (0.5 + 0.5 * sin(u * 2 - q))
      disk(v * wid * cos(u), v * sin(u), r, r, ink)
    }
    c.restore()
  }
  tissue(1.21 + joy * 0.12, 0.89, 0.084)
  tissue(1.105 + joy * 0.08, 0.43, 0.16)
  // Species are variations in the membrane, antennae, ears and pigment.
  both((k) => {
    c.rotate(0.038 * sin(q * 2.77 + k) + joy * 0.085 * k)
    switch (s) {
      case 'fox':
        c.fillStyle = ink
        c.fill(new Path2D('M4 -35 Q43 -67 46 -63 Q49 -60 37 -10Z'))
        break
      case 'rabbit':
        disk(15, -43, 9, 29, ink, 0.25 + 0.12 * beat * k)
        break
      case 'dog':
        disk(41, -10, 12, 27, deep, -0.32)
        break
      case 'orangutan':
        disk(43, 0, 11, 16, deep)
        break
      case 'axolotl':
        for (let j = -1; j <= 1; j++) disk(45, 16 * j, 14, 4, deep, j * 0.54)
        break
      case 'panda':
        disk(32, -32, 14, 14, black)
        break
      case 'frog':
        disk(23, -29, 17, 17, ink)
        break
      case 'deer':
        disk(36, -30, 14, 6, ink, -0.59)
        stroke('M16 -34 Q30 -52 21 -65 M23 -50 L38 -61 M25 -54 L15 -61', 4.6, deep)
        break
      case 'penguin':
        disk(39, 13, 7.5, 18, ink, -0.56)
        break
    }
  })
  if (s === 'flamingo') {
    stroke('M-18 -36 Q-21 -48 -9 -53 M-17 -40 Q-10 -55 0 -48', 4, ink)
  }
  tissue(1, 0, 1)
  c.translate(4.8 * gl, 3.2 * gt)
  const gap = s === 'frog' ? 22 : 16.8 + 1.45 * sin(a),
    ey = s === 'frog' ? -25 : -5
  const blink = (time + ph * 0.27) % 4.8,
    shut = blink < 0.115
  const look = 6.2 + 0.7 * sin(ph) + 0.9 * joy
  both((k) => {
    if (s === 'panda') disk(gap, ey, 11, 16, black, 0.53)
    if (s === 'fox') disk(22, 11, 16, 6, '#ffeacb', -0.38)
    if (s === 'orangutan') disk(12, -4, 20, 15, '#eea47c')
    if (s === 'deer') for (let j = 0; j < 3; j++) disk(8 + j * 8, -27 + j * 3, 1.8, 1.8, '#fff3da')
    const col = s === 'panda' ? 'white' : face
    if (joy > 0.48) {
      c.translate(gap, ey)
      stroke('M-5 1 Q0 -6 5 1', 1.8, col)
    } else if (shut) {
      disk(gap, ey, look, 0.9, col)
    } else {
      if (light) disk(gap, ey, look + 0.4, look + 0.4, '#b9b9ba')
      disk(gap, ey, look, look, 'white')
      disk(gap + 2.35 * gl * k, ey + 2.26 * gt, look * 0.49, look * 0.49, black)
    }
  })
  if (s === 'flamingo') {
    c.fillStyle = '#ffba4e'
    c.fill(new Path2D('M-10 9 Q10 4 12 12 Q13 19 7 24 Q6 15 -10 15Z'))
    c.fillStyle = black
    c.fill(new Path2D('M5 14 L12 13 Q13 20 7 24Z'))
  } else if (s === 'penguin') {
    c.fillStyle = '#ff9f20'
    c.fill(new Path2D('M-8 8 Q0 5 8 8 L0 14Z'))
  } else {
    if (s === 'dog' || s === 'deer' || s === 'panda') disk(0, 7, 4.3, 2.6, black)
    if (joy > 0.48) stroke('M-6 12 Q0 18 6 12', 1.85, face)
    else if (joy > 0 || (abs(gl) + abs(gt) < 0.14 && gazeX !== 0)) disk(0, 12.7, 3.6, 3.4, face)
    else disk(0, 12.7, 7, 1.04, face)
  }
  c.restore()
}
