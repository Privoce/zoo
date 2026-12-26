import { portrait } from './animals.js'

const { PI, sin, cos, min, max, abs, sqrt } = Math
const TAU = 2 * PI
export const clamp = (v, a, b) => max(a, min(b, v))
const positions = [
  [0.495, 0.51, 1.24],
  [0.167, 0.38, 0.83],
  [0.325, 0.757, 0.72],
  [0.785, 0.323, 0.875],
  [0.772, 0.764, 0.62],
  [0.399, 0.159, 0.51],
]
const pocket = [
  [0.39, 0.474, 1.05],
  [0.22, 0.159, 0.69],
  [0.73, 0.714, 0.66],
  [0.759, 0.25, 0.71],
  [0.236, 0.8, 0.57],
  [0.8, 0.482, 0.435],
]
export function field(p) {
  const c = p.drawingContext
  const actors = new Map(),
    ripples = [],
    letters = []
  let previous = ''
  function update(park, key) {
    if (previous !== key) {
      actors.clear()
      letters.length = 0
      ripples.length = 0
      previous = key
    }
    const next = park.animals.map((a) => a.id)
    for (const id of actors.keys()) if (!next.includes(id)) actors.delete(id)
    for (const a of park.animals) {
      const node = actors.get(a.id) || { x: null, y: null, dx: 0, dy: 0, gx: 0, gy: 0, joy: 0, walk: 0 }
      node.pet = a
      actors.set(a.id, node)
    }
  }
  function bounds(w, h) {
    const slim = w <= 720,
      flat = h < 510 && w > h && w >= 520
    const top = flat ? 56 : slim ? 102 : 92,
      floor = flat ? 58 : slim ? 110 : 95
    return { slim, flat, x: 0, y: top, w, h: max(120, h - top - floor) }
  }
  function walkTo(x, y) {
    const box = bounds(p.width, p.height)
    return { x: clamp(x / box.w, 0.065, 0.935), y: clamp((y - box.y) / box.h, 0.1, 0.9) }
  }
  function ripple(x, y, color) {
    ripples.push({ x, y, color, age: 0 })
    if (ripples.length > 10) ripples.shift()
  }
  function event(e) {
    for (const id of [e.from, e.target]) {
      const o = actors.get(id)
      if (o) o.joy = 1
    }
    if (actors.has(e.from) && actors.has(e.target) && e.from !== e.target)
      letters.push({ from: e.from, to: e.target, age: 0, link: ['share', 'gift'].includes(e.type) })
  }
  function arrange(box, env) {
    const { t, dt, mx, my, drag, scale } = env
    const { slim, flat, w, h, y } = box
    const n = actors.size
    const dense = n > 6
    const cols = Math.max(1, Math.ceil(sqrt(((n * w) / h) * 0.72)))
    const rows = Math.ceil(n / cols)
    const base = dense
      ? min((w / cols) * 0.54, (h / rows) * 0.6, 155)
      : slim
        ? min(w * 0.258, h * 0.216)
        : min(w * 0.132, h * 0.238, 240)
    const ordered = [...actors.values()].sort((a, b) => a.pet.slot - b.pet.slot)
    ordered.forEach((o, i) => {
      const { pet } = o
      const k = pet.slot
      const [sx, sy, weight] = dense
        ? [((i % cols) + 0.5) / cols, (Math.floor(i / cols) + 0.5) / rows, 1]
        : n === 1
          ? [0.5, 0.48, 1.45]
          : n === 2 && ordered.some((o) => o.pet.id === 'creator_suhan1996')
            ? slim && !flat
              ? pet.mine
                ? [0.39, 0.36, 1.28]
                : [0.68, 0.704, 0.93]
              : pet.mine
                ? [0.337, 0.47, 1.39]
                : [0.66, 0.55, 1.04]
            : (slim && !flat ? pocket : positions)[k % 6]
      const size = base * weight * scale * (pet.mine && k !== 0 ? 1.13 : 1)
      const phase = 2.33 * k + 1
      const ux = pet.x ?? sx,
        uy = pet.y ?? sy
      const ix = w * ux + min(32, w * 0.024) * sin(t * 0.34 + phase) + w * 0.005 * sin(t * 0.91 + k)
      const iy = y + uy * h + min(18, h * 0.025) * cos(t * 0.38 - phase)
      const targetX = clamp(ix, size * 0.69, w - size * 0.69)
      const targetY = clamp(iy, y + size * (pet.species === 'rabbit' ? 0.73 : 0.54), y + h - size * 0.58 - 21)
      if (o.x == null || o.w !== w || o.h !== h) {
        o.x = targetX
        o.y = targetY
        o.w = w
        o.h = h
      }
      const gap = Math.hypot(targetX - o.x, targetY - o.y)
      const f = min(1, dt * 5, (dt * 540) / max(gap, 1))
      o.x += (targetX - o.x) * f
      o.y += (targetY - o.y) * f
      o.walk = clamp((gap - 10) / 70, 0, 1)
      o.size = size
      if (drag?.id === pet.id && drag.moved) {
        o.x = clamp(mx, size * 0.5, w - size * 0.5)
        o.y = clamp(my, y + size * 0.5, y + h - size * 0.5)
      }
      o.joy = max(0, o.joy - dt * 0.96)
    })
    for (let run = 0; run < 2; run++) {
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const a = ordered[i],
            b = ordered[j],
            dx = b.x - a.x,
            dy = b.y - a.y
          const d = Math.hypot(dx, dy)
          const overlap = (a.size + b.size) * 0.58 + (abs(dy) / (d || 1)) * 23 - d
          if (overlap <= 0) continue
          for (const [node, side] of [
            [a, -1],
            [b, 1],
          ]) {
            if (node.pet.mine) continue
            const fraction = a.pet.mine || b.pet.mine ? 1 : 0.5
            node.x = clamp(
              node.x + side * (d ? dx / d : 1) * overlap * fraction,
              node.size * 0.61,
              w - node.size * 0.61,
            )
            node.y = clamp(
              node.y + side * (dy / (d || 1)) * overlap * fraction,
              y + node.size * 0.57,
              y + h - node.size * 0.55 - 17,
            )
          }
        }
    }
    for (const o of ordered) {
      const gx = mx == null ? sin(t * 0.41 + o.pet.slot) * 0.55 : (mx - o.x) / 175
      const gy = mx == null ? cos(t * 0.32 + o.pet.slot) * 0.21 : (my - o.y) / 175
      o.gx += (gx - o.gx) * min(dt * 8, 1)
      o.gy += (gy - o.gy) * min(dt * 8, 1)
    }
    return ordered
  }
  // A sheet of coupled oscillators: changing the clock bends the whole shore,
  // moving a resident tugs on the nearest lines. No bitmap or imported map.
  function shore(box, env, residents) {
    const { w, h, y, slim } = box,
      { t, minute, theme } = env
    if (!env.lines) return
    const active = residents.find((o) => o.pet.mine) || residents[0]
    const n = slim ? 30 : 42
    const cy = y + h * 0.5
    const hour = (minute / 1440) * TAU,
      wind = t * 0.14
    const lobe = wind * 0.34 + hour,
      peak = 1.4 + 0.36 * sin(wind * 0.25) - hour
    const shift = 0.21 * cos(wind + hour)
    const s = slim ? 0.986 : 0.92
    const R = slim ? 192 : 260
    c.save()
    c.lineWidth = slim ? 0.54 : 0.64
    // Fade the lines at the control strips while keeping a full-bleed print.
    if (env.clean || env.page || env.printing) c.strokeStyle = theme.ink
    else {
      const fade = c.createLinearGradient(0, 0, 0, p.height)
      const top = y / p.height,
        bottom = (p.height - y - h) / p.height
      fade.addColorStop(0, theme.ink + '17')
      fade.addColorStop(top * 0.79, theme.ink + '30')
      fade.addColorStop(min(0.48, top * 1.6), theme.ink)
      fade.addColorStop(max(0.52, 1 - bottom * 1.45), theme.ink)
      fade.addColorStop(1 - bottom * 0.9, theme.ink + '39')
      fade.addColorStop(1, theme.ink + '10')
      c.strokeStyle = fade
    }
    for (let j = 0; j < n; j++) {
      const k = j / (n - 1)
      c.beginPath()
      for (let i = 0; i <= R; i++) {
        const a = (TAU * i) / R
        const crest = 0.105 * sin(3 * a + lobe + k * 1.2) + 0.067 * cos(5 * a + peak - k * 1.2)
        const radius = s * (0.9 + k * 0.405 + 0.066 * sin(2 * a + k * 2.8 + shift) + crest)
        let x = w * (0.49 + cos(a) * radius * 0.575),
          z = cy + sin(a) * radius * h * 0.543
        if (active) {
          const dx = x - active.x,
            dy = z - active.y
          const v = (0.079 * active.size * active.size) / (active.size * active.size * 0.8 + dx * dx + dy * dy)
          x += dx * v
          z += dy * v
        }
        c.lineTo(x, z)
      }
      c.closePath()
      c.globalAlpha = (0.05 + 0.3 * sin(PI * k) ** 2) * env.lines
      c.stroke()
    }
    c.restore()
  }
  function draw(env, w = p.width, h = p.height) {
    const box = bounds(w, h),
      arr = arrange(box, env)
    const { dt, t, theme } = env
    shore(box, env, arr)
    for (const pulse of ripples) {
      pulse.age += dt * 0.74
      const u = pulse.age
      c.save()
      c.strokeStyle = pulse.color
      for (let i = 0; i < 4; i++) {
        c.globalAlpha = max(0, (1 - u) * 0.74)
        c.lineWidth = 0.85
        c.beginPath()
        c.arc(pulse.x, pulse.y, 5 + u * (99 + 11 * i), 0, TAU)
        c.stroke()
      }
      c.restore()
    }
    while (ripples[0]?.age > 1) ripples.shift()
    for (const o of arr) {
      const { pet, x, y, size } = o
      portrait(c, pet, x, y, size, t, o.gx, o.gy, o.joy, o.walk)
    }
    for (const gift of letters) {
      gift.age += dt * 0.71
      const a = actors.get(gift.from),
        b = actors.get(gift.to)
      if (!a || !b) continue
      const u = min(gift.age, 1)
      c.save()
      for (let j = 0; j < 33; j++) {
        const v = max(0, u - j * 0.008)
        const x = a.x + (b.x - a.x) * v,
          y = a.y + (b.y - a.y) * v - sin(v * PI) * min(box.h * 0.18, abs(a.x - b.x) * 0.55)
        c.globalAlpha = 1 - j / 33
        c.beginPath()
        c.fillStyle = gift.link ? theme.ink : a.pet.color
        c.arc(x, y, j === 0 ? 7 : 1.8, 0, TAU)
        c.fill()
      }
      c.restore()
      if (u === 1) b.joy = 0.8
    }
    while (letters[0]?.age >= 1) letters.shift()
    return arr
  }
  return { update, event, draw, walkTo, ripple, actors }
}
