// The scene and interaction surface share the same p5 drawing context.
// Hit regions are reconstructed from the exact typeset bounds on each frame.
export const paper = {
  paper: '#f6f5ef',
  ink: '#171715',
  muted: '#656561',
  line: '#bcbdb6',
  spot: '#f24318',
  wash: '#e8e8df',
}
export const night = {
  paper: '#171817',
  ink: '#f2f2ea',
  muted: '#b2b5af',
  line: '#51534f',
  spot: '#ff653c',
  wash: '#2c2d2b',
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
    if (y + h > 0 && x + w > 0 && x < p.width && y < p.height) regions.push(rec)
    return key === (state.focus || state.hover)
  }
  function find(x, y) {
    for (let i = regions.length - 1; i >= 0; i--) {
      const a = regions[i]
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
      plus: 'M2 12H22 M12 2V22',
      right: 'M2 12H22 M14 4L22 12L14 20',
      back: 'M22 12H2 M10 4L2 12L10 20',
      expand: 'M3 9V3H9 M15 3H21V9 M3 15V21H9 M15 21H21V15',
      studio: 'M1 6H23 M1 18H23 M8 2V10 M16 14V22',
      library: 'M2 3V21 M8 3V21 M13 4L21 20',
      feed: 'M12 1V23 M2.48 6.5L21.52 17.5 M2.48 17.5L21.52 6.5',
      wave: 'M1 10 Q5 3 12 8 Q19 13 23 6 M1 18 Q5 11 12 16 Q19 21 23 14',
      share: 'M9 15L15 9 M10 7L13 4C18 -1 25 6 20 11L17 14 M14 17L11 20C6 25 -1 18 4 13L7 10',
      visit: 'M2 12H22M14 4L22 12L14 20',
      invite: 'M2 12H22 M12 2V22',
      down: 'M5 9L12 16L19 9',
      edit: 'M5 15L16 4L20 8L9 19L3 21Z',
      save: 'M12 2V16M6 10L12 16L18 10M2 18V22H22V18',
    }
    c.save()
    c.translate(x - size / 2, y - size / 2)
    c.scale(size / 24, size / 24)
    c.strokeStyle = ink
    c.lineWidth = 1.9
    c.lineCap = 'square'
    c.lineJoin = 'miter'
    if (name === 'sound' || name === 'mute') {
      for (let k = 0; k < 5; k++) {
        const h = name === 'mute' ? 1 : 3.6 + Math.sin(p.millis() * 0.007 + k * 1.8) * 3
        rule(2 + 5 * k, 12 - h, 2 + 5 * k, 12 + h, ink, 2.1)
      }
    } else c.stroke(new Path2D(paths[name] || paths.right))
    c.restore()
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
  function finish() {
    const focused = regions.find((a) => a.key === state.focus)
    if (focused) {
      c.save()
      c.strokeStyle = state.theme.spot
      c.lineWidth = 1.5
      c.strokeRect(focused.x, focused.y, focused.w, focused.h)
      c.restore()
      if (p.canvas.getAttribute('aria-label') !== focused.name) p.canvas.setAttribute('aria-label', focused.name)
    }
  }
  return {
    label,
    width,
    rule,
    box,
    point,
    word,
    hit,
    find,
    glyph,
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
