import { clamp } from './field.js'

// The scene and interaction surface share the same p5 drawing context.
// Hit regions are reconstructed from the exact typeset bounds on each frame.
export const paper = {
  paper: '#f6f5ef',
  ink: '#171715',
  muted: '#656561',
  line: '#bcbdb6',
  spot: '#0066ff',
  wash: '#e8e8df',
}
const sans = '"Helvetica Neue", Helvetica, Arial, "PingFang SC", sans-serif'
const fixed = '"SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace'
const TAU = Math.PI * 2
export function press(p, state) {
  const c = p.drawingContext
  let regions = []
  function font(size, weight = 500, mono = false) {
    c.font = weight + ' ' + size + 'px ' + (mono ? fixed : sans)
  }
  function width(str, size = 15, weight = 500, mono = false) {
    font(size, weight, mono)
    return c.measureText(str).width
  }
  function wrap(message, max, size, weight = 450, mono = false) {
    const lines = []
    for (const part of String(message).split('\n')) {
      let line = ''
      for (const bit of part.split(/(\s+|[\u3000-\u9fff])/u)) {
        if (!bit) continue
        if (width(line + bit, size, weight, mono) > max) {
          if (line.trim()) lines.push(line.trim())
          line = ''
        }
        if (width(bit, size, weight, mono) > max) {
          for (const ch of bit) {
            if (line && width(line + ch, size, weight, mono) > max) {
              lines.push(line)
              line = ''
            }
            line += ch
          }
        } else if (line || bit.trim()) line += bit
      }
      if (line.trim()) lines.push(line.trim())
    }
    return lines
  }
  function label(str, x, y, size = 15, options = {}) {
    const { align = 'left', color = state.theme.ink, weight = 500, mono = false, max = Infinity } = options
    font(size, weight, mono)
    c.textBaseline = 'middle'
    c.textAlign = align
    c.fillStyle = color
    let out = String(str)
    if (c.measureText(out).width > max) {
      let lo = 0,
        hi = out.length
      while (hi - lo > 1) {
        const mid = (hi + lo) >> 1
        if (c.measureText(out.slice(0, mid) + '…').width <= max) lo = mid
        else hi = mid
      }
      out = out.slice(0, lo) + '…'
    }
    c.fillText(out, Math.round(x), Math.round(y))
    return c.measureText(out).width
  }
  function rule(x, y, x1, y1, color = state.theme.line, width = 1) {
    c.beginPath()
    c.strokeStyle = color
    c.lineWidth = width
    c.moveTo(x, y)
    c.lineTo(x1, y1)
    c.stroke()
  }
  function box(x, y, w, h, color = state.theme.ink) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function point(x, y, r, col = state.theme.ink) {
    c.beginPath()
    c.fillStyle = col
    c.arc(x, y, r, 0, TAU)
    c.fill()
  }
  function hit(key, name, x, y, w, h, fn, extra = {}) {
    const rec = { key, name, x, y, w, h, fn, ...extra }
    // A panel can scroll. Keep offscreen rows in keyboard order but never
    // let a row receive a pointer event under the fixed header.
    if (rec.panelTop != null || (y + h > 0 && x + w > 0 && x < p.width && y < p.height)) regions.push(rec)
    return key === (state.focus || state.hover)
  }
  function find(x, y) {
    for (let i = regions.length - 1; i >= 0; i--) {
      const a = regions[i]
      if (a.panelTop != null && y < a.panelTop) continue
      if (x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h) return a
    }
  }
  function word(name, x, y, fn, opts = {}) {
    const {
      key = name,
      size = 15,
      weight = 500,
      mono = false,
      align = 'left',
      pad = 10,
      active = false,
      color = state.theme.ink,
      arrow = false,
    } = opts
    const w = width(name, size, weight, mono) + (arrow ? size + 7 : 0)
    const left = align === 'left' ? x : align === 'right' ? x - w : x - w / 2
    const hot = hit(key, name, left - pad, y - 19, w + pad * 2, 38, fn)
    const col = hot ? state.theme.spot : color
    label(name, left, y, size, { weight, color: col, mono })
    if (arrow) glyph('out', left + w - size * 0.5, y - 1, size, col)
    if (active) rule(left, y + 13, left + w, y + 13, col, 1.4)
    return w
  }
  function glyph(name, x, y, size, ink = state.theme.ink) {
    const paths = {
      out: 'M5 19 L19 5 M5 5 H19 V19',
      cross: 'M4 4L20 20 M4 20L20 4',
      globe: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0 M2 12H22 M12 2C6 7 6 17 12 22C18 17 18 7 12 2Z',
      volume: 'M2 9H6L11 5V19L6 15H2Z M15 9C17 11 17 13 15 15 M18 5C23 9 23 15 18 19',
      muted: 'M2 9H6L11 5V19L6 15H2Z M16 9L22 15 M16 15L22 9',
      check: 'M3 12L9 18L21 5',
      plus: 'M2 12H22 M12 2V22',
      minus: 'M2 12H22',
      right: 'M2 12H22 M14 4L22 12L14 20',
      left: 'M22 12H2 M10 4L2 12L10 20',
      down: 'M4 8L12 16L20 8',
      up: 'M4 16L12 8L20 16',
      share: 'M12 15V2M6 8L12 2L18 8M4 12V22H20V12',
      repost: 'M2 9L6 5L10 9M6 5V18H12 M22 15L18 19L14 15M18 19V6H12',
      copy: 'M8 8H21V21H8ZM3 16V3H16',
      save: 'M12 2V16M6 10L12 16L18 10M2 18V22H22V18',
    }
    c.save()
    c.translate(x - size / 2, y - size / 2)
    c.scale(size / 24, size / 24)
    c.strokeStyle = ink
    c.lineWidth = 1.9
    c.lineCap = 'square'
    c.lineJoin = 'miter'
    if (name === 'sound') {
      for (let k = 0; k < 5; k++) {
        const h = 3.6 + Math.sin(p.millis() * 0.007 + k * 1.8) * 3
        rule(2 + 5 * k, 12 - h, 2 + 5 * k, 12 + h, ink, 2.1)
      }
    } else c.stroke(new Path2D(paths[name] || paths.right))
    c.restore()
  }
  function drawerRow(title, x, right, y, height, active, icon = 'right') {
    const { ink, spot, line } = state.theme
    const color = active ? spot : ink
    const center = y + height / 2
    label(title, x, center, 17, { color, weight: 520, max: right - x - 30 })
    if (icon) glyph(icon, right - 10, center, 20, icon === 'check' ? spot : color)
    rule(x, y + height, right, y + height, line, 0.8)
  }
  function logo(x, y, h, t) {
    const ink = state.theme.ink
    c.save()
    c.translate(x, y)
    c.scale(h / 52, h / 52)
    c.fillStyle = ink
    c.fill(new Path2D('M0 1H47V12L22 39H47V51H0V40L25 13H0Z'))
    for (let j = 0; j < 2; j++) {
      c.beginPath()
      c.ellipse(69.5 + j * 48, 26, 25.5, 26, 0, 0, TAU)
      c.ellipse(69.5 + j * 48, 26, 10.7, 14.4, 0, 0, TAU)
      c.fill('evenodd')
    }
    c.translate(154, 8)
    c.rotate(t * 0.175)
    for (let i = 0; i < 8; i++) {
      c.rotate(Math.PI / 8)
      box(-9, -0.94, 18, 1.88, state.theme.spot)
    }
    c.restore()
  }
  function fieldLogo(h) {
    const w = p.width
    const margin = clamp(w * 0.04, 20, 56)
    const logoSize = clamp(Math.min(w * 0.043, h * 0.057), 24, 45)
    const logoY = Math.min(margin, h * 0.043)
    logo(margin, logoY, logoSize, state.t)
    return { margin, logoY, logoSize }
  }
  function animalTargets(animals, scale, select) {
    const { theme } = state
    for (const o of animals) {
      const { pet } = o
      const x = o.x * scale
      const y = o.y * scale + (p.height * (1 - scale)) / 2
      const size = o.size * scale
      const r = size * (pet.species === 'capybara' ? 0.61 : 0.52)
      const name = pet.name
      const choose = () => select?.(pet)
      // Always keep the body reachable. Only a visible label extends its hit area.
      if ((state.focus || state.hover) !== pet.id) {
        hit(pet.id, name, x - r, y - r, 2 * r, 2 * r, choose, { actor: o })
        continue
      }
      const fs = p.width <= 720 ? 12 : 13
      const maxW = clamp(size * 1.4, 42, 125)
      const tw = Math.min(width(name, fs, 500, true), maxW)
      const y1 = y + size * (pet.species === 'frog' ? 0.64 : 0.58) + 15
      const ax = clamp(x - tw / 2, 8, p.width - tw - 8)
      label(name, ax, y1, fs, { mono: true, color: theme.muted, max: maxW })
      const a = Math.min(x - r, ax - 3),
        b = Math.max(x + r, ax + tw + 3)
      hit(pet.id, name, a, y - r, b - a, y1 - y + r + 14, choose, { actor: o })
    }
  }
  // Attach the sheet to the same scaled position as its animal. Its own
  // hit region takes priority over overlapping body and drag targets.
  function postNotes(animals, scale, L, read) {
    for (const { pet, x, y, size } of animals) {
      const post = state.notes.get(pet.id)
      if (!post) continue
      const cx = x * scale
      const cy = y * scale + (p.height * (1 - scale)) / 2
      const offset = size * scale * 0.46 + 14
      const right = cx + offset <= p.width - 23
      const nx = clamp(cx + (right ? offset : -offset), 23, p.width - 23)
      const ny = clamp(cy - size * scale * 0.4, nx < 150 || nx > p.width - 150 ? 90 : 23, p.height - 23)
      const name = L('Read ' + pet.name + '’s post', '阅读 ' + pet.name + ' 的动态')
      const hot = hit('note:' + pet.id, name, nx - 22, ny - 22, 44, 44, () => read(post.id))
      c.save()
      c.translate(nx, ny)
      c.rotate(hot ? 0 : right ? 0.14 : -0.14)
      c.fillStyle = state.theme.spot
      const sheet = new Path2D('M-11 -14H4L11 -7V14H-11Z')
      c.strokeStyle = state.theme.paper
      c.lineWidth = 3
      c.stroke(sheet)
      c.fill(sheet)
      c.fillStyle = '#a8cdff'
      c.fill(new Path2D('M4 -14V-7H11Z'))
      for (const y of [-3, 1, 5]) rule(-6.5, y, y === 5 ? 2 : 6.5, y, '#fff', 1.6)
      c.restore()
    }
  }
  function finish(description) {
    const focused = regions.find((a) => a.key === state.focus)
    const name = focused?.name || description
    if (name && p.canvas.getAttribute('aria-label') !== name) p.canvas.setAttribute('aria-label', name)
    if (focused) {
      c.save()
      if (focused.panelTop != null) {
        c.beginPath()
        c.rect(0, focused.panelTop, p.width, p.height - focused.panelTop)
        c.clip()
      }
      c.strokeStyle = state.theme.spot
      c.lineWidth = 1.5
      c.strokeRect(focused.x, focused.y, focused.w, focused.h)
      c.restore()
    }
  }
  return {
    label,
    width,
    wrap,
    rule,
    box,
    point,
    word,
    hit,
    find,
    glyph,
    drawerRow,
    fieldLogo,
    animalTargets,
    postNotes,
    logo,
    finish,
    font,
    get regions() {
      return regions
    },
    reset() {
      regions = []
    },
  }
}
