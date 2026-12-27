import { gazeFor, portrait } from './animals.js'

const { sin, cos, min, max, abs, sqrt } = Math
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
// Four figures can use the open corners without shrinking the visitors.
const quartet = [
  [0.18, 0.6, 1.21],
  [0.8, 0.385, 1.2],
  [0.404, 0.243, 1.49],
  [0.574, 0.707, 1.5],
]
const tallQuartet = [
  [0.265, 0.176, 1.17],
  [0.704, 0.795, 1.17],
  [0.7, 0.348, 1.48],
  [0.292, 0.61, 1.51],
]
export function field(p) {
  const c = p.drawingContext
  const actors = new Map()
  let placementOrder = 0
  function update(park) {
    const next = park.animals.map((a) => a.id)
    for (const id of actors.keys()) if (!next.includes(id)) actors.delete(id)
    for (const a of park.animals) {
      const node = actors.get(a.id) || { x: null, y: null, gaze: { x: 0, y: 0, attention: 0 }, joy: 0, walk: 0 }
      node.pet = a
      actors.set(a.id, node)
    }
  }
  function bounds(w, h) {
    const slim = w <= 720,
      flat = h < 510 && w > h && w >= 520
    const top = flat ? 48 : slim ? 68 : 76,
      floor = top
    return { slim, flat, x: 0, y: top, w, h: max(120, h - top - floor) }
  }
  function place(actor, x, y) {
    const box = bounds(p.width, p.height)
    // These anchors belong only to this canvas, never to the animal's data.
    actor.position = { x: clamp(x / box.w, 0, 1), y: clamp((y - box.y) / box.h, 0, 1), order: ++placementOrder }
    actor.x = null
  }
  function spacing(a, b, vertical) {
    const lower = vertical < 0 ? a : b
    const ears = lower.pet.species === 'rabbit' ? lower.size * 0.15 : 0
    return (a.size + b.size) * 0.58 + abs(vertical) * (32 + ears)
  }
  // Slide the other animal toward a free direction, even in a corner.
  function yieldSpace(anchor, other, box, dt) {
    const margin = other.size * 0.61
    const top = box.y + other.size * 0.57
    const bottom = box.y + box.h - other.size * 0.55 - 17
    const angle = Math.atan2(other.y - anchor.y, other.x - anchor.x)
    for (let i = 0; i < 32; i++) {
      const a = angle + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 16)
      const space = spacing(anchor, other, sin(a))
      const x = anchor.x + cos(a) * space
      const y = anchor.y + sin(a) * space
      if (x < margin || x > box.w - margin || y < top || y > bottom) continue
      const amount = i ? min(1, dt * 10) : 1
      other.x += (x - other.x) * amount
      other.y += (y - other.y) * amount
      return true
    }
    return false
  }
  function arrange(box, env) {
    const { t, dt, mx, my, drag } = env
    const held = drag?.moved ? drag.actor : null
    const { slim, flat, w, h, y } = box
    const n = actors.size
    const stacked = w < h * 1.03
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
          ? [0.5, 0.48, slim ? 1.72 : 1.57]
          : n === 2
            ? stacked
              ? i === 0
                ? [0.345, 0.303, 1.48]
                : [0.672, 0.69, pet.species === 'capybara' ? 1.5 : 1.24]
              : i === 0
                ? [0.329, 0.423, 1.5]
                : [0.678, 0.556, pet.species === 'capybara' ? 1.54 : 1.27]
            : n === 4
              ? (stacked ? tallQuartet : quartet)[i]
              : (slim && !flat ? pocket : positions)[k % 6]
      const size = base * weight * (pet.mine && k !== 0 ? 1.13 : 1)
      const phase = 2.33 * k + 1
      let ix, iy
      if (o === held) {
        ix = mx + drag.dx
        iy = my + drag.dy
      } else if (o.position) {
        ix = w * o.position.x
        iy = y + h * o.position.y
      } else {
        ix = w * sx + min(32, w * 0.024) * sin(t * 0.34 + phase) + w * 0.005 * sin(t * 0.91 + k)
        iy = y + sy * h + min(18, h * 0.025) * cos(t * 0.38 - phase)
      }
      const targetX = clamp(ix, size * 0.69, w - size * 0.69)
      const targetY = clamp(iy, y + size * (pet.species === 'rabbit' ? 0.73 : 0.54), y + h - size * 0.58 - 21)
      if (o === held || o.x == null || o.w !== w || o.h !== h) {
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
      // Protect the current grab first, then the most recent drop. Keep
      // the original layout priority until the user rearranges the field.
      o.priority = o === held ? Infinity : (o.position?.order ?? (pet.mine ? 0 : -1))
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
          const overlap = spacing(a, b, dy / (d || 1)) - d
          if (overlap <= 0) continue
          const anchor = a.priority === b.priority ? null : a.priority > b.priority ? a : b
          if (anchor && yieldSpace(anchor, anchor === a ? b : a, box, dt)) continue
          for (const [node, side] of [
            [a, -1],
            [b, 1],
          ]) {
            if (node === anchor) continue
            const fraction = anchor ? 1 : 0.5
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
    const tracking = !env.page && !env.settings && mx != null && my != null
    for (const o of ordered) {
      const gaze = gazeFor(o.pet, tracking ? mx - o.x : null, tracking ? my - o.y : null, o.size, t)
      // Notice nearby movement quickly, then ease back to wandering at a slower rate.
      const ease = 1 - Math.exp(-dt * (6 + 8 * gaze.attention))
      o.gaze.x += (gaze.x - o.gaze.x) * ease
      o.gaze.y += (gaze.y - o.gaze.y) * ease
      o.gaze.attention += (gaze.attention - o.gaze.attention) * ease
    }
    return ordered
  }
  function draw(env, w = p.width, h = p.height) {
    const arr = arrange(bounds(w, h), env)
    for (const o of arr) {
      const { pet, x, y, size } = o
      const elapsed = (performance.now() - o.greeting) / 1000
      if (pet.id === 'creator_suhan1996' && elapsed >= 0 && elapsed < 3) {
        let gesture
        try {
          gesture = window.capiGreeting(p, elapsed)
        } catch {}
        const value = (k, min, max) => (Number.isFinite(gesture?.[k]) ? clamp(gesture[k], min, max) : 0)
        c.save()
        c.translate(x, y - size * value('lift', -0.04, 0.24))
        c.rotate(value('tilt', -0.45, 0.45))
        const gaze = { x: value('gazeX', -1, 1), y: value('gazeY', -1, 1), attention: 1 }
        portrait(p, pet, 0, 0, size, env.t, gaze, value('joy', 0, 1))
        c.restore()
      } else portrait(p, pet, x, y, size, env.t, o.gaze, o.joy, o.walk)
    }
    return arr
  }
  return { update, draw, place, actors }
}
