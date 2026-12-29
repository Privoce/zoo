import { gazeFor, portrait } from './animals.js'
import { capiGesture, capiId } from './abilities.js'

const { sin, cos, min, max, abs, sqrt } = Math
export const clamp = (v, a, b) => max(a, min(b, v))
export const fieldFrameRate = 45

export function petOnMove(actor, event) {
  if (actor && Math.hypot(event.movementX, event.movementY) > 2) actor.joy = min(0.86, actor.joy + 0.073)
}

function grid(w, h, count, minCols = 1) {
  const cols = max(minCols, Math.ceil(sqrt(((count * w) / h) * 0.72)))
  const rows = Math.ceil(count / cols)
  return { cols, rows, offset: 0, size: min((w / cols) * 0.54, (h / rows) * 0.6, 155) }
}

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
// A drop updates one anchor only. A second viewer cannot write an older copy
// of the rest of the layout over the active tab's changes.
const anchorKey = 'zoo:position:v1:'
const fraction = (value) => Number.isFinite(value) && value >= 0 && value <= 1

export function field(p, storage) {
  const c = p.drawingContext
  const actors = new Map()
  let placementOrder = 0
  function restore(actor) {
    try {
      const saved = JSON.parse(storage.getItem(anchorKey + actor.pet.id))
      if (!saved) {
        actor.position = undefined
        return
      }
      const { x, y, order } = saved
      if (!fraction(x) || !fraction(y) || !Number.isSafeInteger(order) || order <= 0) return
      actor.position = { x, y, order }
      placementOrder = max(placementOrder, order)
    } catch {
      // A broken entry or blocked storage must never prevent playing.
    }
  }
  function sync(key) {
    if (key === null) {
      for (const actor of actors.values()) restore(actor)
    } else if (key.startsWith(anchorKey)) {
      const actor = actors.get(key.slice(anchorKey.length))
      if (actor) restore(actor)
    }
  }
  function update(park) {
    const next = park.animals.map((a) => a.id)
    for (const id of actors.keys()) if (!next.includes(id)) actors.delete(id)
    for (const a of park.animals) {
      const node = actors.get(a.id) || { x: null, y: null, gaze: { x: 0, y: 0, attention: 0 }, joy: 0, walk: 0 }
      node.pet = a
      if (storage && !actors.has(a.id)) restore(node)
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
    // Store the requested position relative to the playable area. Collisions,
    // panel scaling and idle motion never change the saved coordinates.
    placementOrder = max(Date.now(), placementOrder + 1)
    actor.position = { x: clamp(x / box.w, 0, 1), y: clamp((y - box.y) / box.h, 0, 1), order: placementOrder }
    actor.x = null
    try {
      storage?.setItem(anchorKey + actor.pet.id, JSON.stringify(actor.position))
      return true
    } catch {
      return false
    }
  }
  function spacing(a, b, vertical) {
    const lower = vertical < 0 ? a : b
    const ears = lower.pet.species === 'rabbit' ? lower.size * 0.15 : 0
    return (a.size + b.size) * 0.58 + abs(vertical) * (32 + ears)
  }
  // Solve destinations before moving. Feeding an eased position back into
  // collision detection made animals repeatedly walk into the same obstacle.
  function settle(o, taken, box) {
    const margin = o.size * 0.69
    const top = box.y + o.size * (o.pet.species === 'rabbit' ? 0.73 : 0.54)
    const bottom = box.y + box.h - o.size * 0.58 - 21
    const x = clamp(o.tx, margin, box.w - margin)
    const y = clamp(o.ty, top, bottom)
    o.tx = x
    o.ty = y
    function clearance(a, px, py) {
      const dy = py - a.ty
      const d = Math.hypot(px - a.tx, dy)
      return d - spacing(a, o, dy / (d || 1))
    }
    const anchor = taken.find((a) => clearance(a, x, y) < 0)
    if (!anchor) return
    const angle = Math.atan2(y - anchor.ty, x - anchor.tx)
    let best = -Infinity
    // Try both sides of the obstruction, including the next row in a crowd.
    for (const extra of [0, o.size * 0.65, o.size * 1.3]) {
      for (let i = 0; i < 32; i++) {
        const a = angle + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 16)
        const space = spacing(anchor, o, sin(a)) + extra
        const px = clamp(anchor.tx + cos(a) * space, margin, box.w - margin)
        const py = clamp(anchor.ty + sin(a) * space, top, bottom)
        let gap = Infinity
        for (const other of taken) gap = min(gap, clearance(other, px, py))
        if (gap <= best) continue
        best = gap
        o.tx = px
        o.ty = py
        if (gap >= -0.001) return
      }
    }
  }
  function arrange(box, env) {
    const { t, dt, mx, my, drag } = env
    const held = drag?.moved ? drag.actor : null
    const { slim, flat, w, h, y } = box
    const n = actors.size
    const stacked = w < h * 1.03
    const cells = box.cells ?? (n > 6 ? grid(w, h, n) : null)
    const base = cells?.size ?? (slim ? min(w * 0.258, h * 0.216) : min(w * 0.132, h * 0.238, 240))
    const ordered = [...actors.values()].sort((a, b) => a.pet.slot - b.pet.slot)
    ordered.forEach((o, i) => {
      const { pet } = o
      const k = pet.slot
      const [sx, sy, weight] = cells
        ? [
            ((i % cells.cols) + 0.5 + cells.offset) / cells.cols,
            (Math.floor(i / cells.cols) + 0.5) / cells.rows,
            1,
          ]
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
      o.tx = o === held ? mx + drag.dx : w * (o.position?.x ?? sx)
      o.ty = o === held ? my + drag.dy : y + h * (o.position?.y ?? sy)
      o.size = size
      // Protect the current grab first, then the most recent drop. Keep
      // the original layout priority until the user rearranges the field.
      o.priority = o === held ? Infinity : (o.position?.order ?? (pet.mine ? 0 : -1))
      o.joy = max(0, o.joy - dt * 0.96)
    })
    const taken = []
    for (const o of [...ordered].sort((a, b) => b.priority - a.priority)) {
      settle(o, taken, box)
      taken.push(o)
    }
    const tracking = !env.page && !env.settings && mx != null && my != null
    for (const o of ordered) {
      // Cats breathe in place. A small drift for other roaming animals is
      // visual only and cannot move a neighbour's destination.
      const drift = o === held || o.position || o.pet.species === 'cat' ? 0 : o.size * 0.03
      const phase = 2.33 * o.pet.slot + 1
      const targetX = o.tx + drift * sin(t * 0.34 + phase)
      const targetY = o.ty + drift * cos(t * 0.38 - phase)
      // Expanding the setup prompt shifts the whole row without resizing
      // it. Move with the canvas even when reduced motion stops the loop.
      if (o === held || o.x == null || o.w !== w || o.h !== h || o.top !== y || o.count !== n) {
        o.x = targetX
        o.y = targetY
        o.w = w
        o.h = h
        o.top = y
        o.count = n
      }
      const gap = Math.hypot(targetX - o.x, targetY - o.y)
      const f = min(1 - Math.exp(-dt * 6), (dt * 540) / max(gap, 1))
      o.x += (targetX - o.x) * f
      o.y += (targetY - o.y) * f
      o.walk = clamp((gap - 10) / 70, 0, 1)
      const gaze = gazeFor(o.pet, tracking ? mx - o.x : null, tracking ? my - o.y : null, o.size, t)
      // Notice nearby movement quickly, then ease back to wandering at a slower rate.
      // A single reduced-motion frame has no later frames to finish easing.
      const ease = env.still ? 1 : 1 - Math.exp(-dt * (6 + 8 * gaze.attention))
      o.gaze.x += (gaze.x - o.gaze.x) * ease
      o.gaze.y += (gaze.y - o.gaze.y) * ease
      o.gaze.attention += (gaze.attention - o.gaze.attention) * ease
    }
    return ordered
  }
  function draw(env, w = p.width, h = p.height, row) {
    const box = bounds(w, h)
    if (row) {
      // Show a centered part of a full Zoo grid at its native scale.
      // Only the visible animals have actors, pointer targets and motion.
      const cells = grid(w, box.h, row.count, actors.size)
      cells.rows = 1
      cells.offset = (cells.cols - actors.size) / 2
      cells.size = max(1, min(cells.size, (row.height - 24) / 1.2))
      box.cells = cells
      box.y = row.top
      box.h = row.height
    }
    const arr = arrange(box, env)
    for (const o of arr) {
      const { pet, x, y, size } = o
      const elapsed = (performance.now() - o.greeting) / 1000
      if (pet.id === capiId && elapsed >= 0 && elapsed < 3) {
        let gesture
        try {
          gesture = window.capiGreeting?.(p, elapsed)
        } catch {}
        gesture ??= capiGesture(p, elapsed)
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
  return { update, draw, place, sync, actors }
}
