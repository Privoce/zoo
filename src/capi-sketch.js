import { portrait } from '../public/animals.js'

// This function travels in capi.js. Keep it self-contained and pass the
// renderer as an argument so a bundler can rename either function.
function install(p, animal, paint) {
  Object.freeze(animal)
  let greetedAt = -Infinity
  p.greetCapi = () => {
    greetedAt = p.performance.now()
  }
  function checkHash() {
    if (p.location.hash === '#greet') p.greetCapi()
  }
  p.addEventListener('hashchange', checkHash)
  p.setup = () => {
    p.pixelDensity(Math.min(p.devicePixelRatio || 1, 2))
    p.createCanvas(p.windowWidth, p.windowHeight).elt.setAttribute('aria-label', animal.name)
    p.frameRate(48)
    checkHash()
  }
  p.windowResized = () => p.resizeCanvas(p.windowWidth, p.windowHeight)

  // A small double bounce plays when capi.js is run without greeting.js.
  function bounce(seconds) {
    const angle = (Math.PI * seconds) / 3
    const wave = Math.sin(angle)
    return {
      lift: wave * 0.12 * Math.sin(angle * 2) ** 2,
      tilt: wave * 0.15 * Math.sin(seconds * 5),
      joy: wave,
    }
  }
  function pose(seconds) {
    if (seconds < 0 || seconds >= 3) return {}
    const u = Math.min(1, seconds / 0.16, (3 - seconds) / 0.28)
    const weight = u * u * (3 - 2 * u)
    const read = (value, min, max) => (Number.isFinite(value) ? weight * Math.min(max, Math.max(min, value)) : 0)
    try {
      const v = typeof p.capiGreeting === 'function' ? p.capiGreeting(p, seconds) : bounce(seconds)
      return {
        lift: read(v?.lift, -0.04, 0.24),
        tilt: read(v?.tilt, -0.45, 0.45),
        joy: read(v?.joy, 0, 1),
        gazeX: read(v?.gazeX, -1, 1),
        gazeY: read(v?.gazeY, -1, 1),
      }
    } catch {
      // A broken local gesture should leave Capi breathing normally.
      return {}
    }
  }
  p.draw = () => {
    const now = p.performance.now()
    const t = now / 1000
    const { lift = 0, tilt = 0, joy = 0, gazeX = 0, gazeY = 0 } = pose((now - greetedAt) / 1000)
    const size = Math.min(p.width * 0.44, p.height * 0.32, 350)
    const x = p.width / 2 + size * 0.036 * Math.sin(t * 0.62)
    const y = p.height * 0.47 + size * 0.022 * Math.cos(t * 0.92)
    const c = p.drawingContext
    c.fillStyle = '#f6f5ef'
    c.fillRect(0, 0, p.width, p.height)
    c.save()
    c.translate(x, y - lift * size)
    c.rotate(tilt)
    paint(c, animal, 0, 0, size, t, gazeX, gazeY, joy)
    c.restore()
    c.fillStyle = '#171715'
    c.font = '500 13px Menlo, Consolas, monospace'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(animal.name, x, y + size * 0.61 + 14)
  }
}

export function capiSketch({ name, species, color }) {
  const data = JSON.stringify({ name, species, color })
  return `// Zoo / Capi / p5.js
;(${install.toString()})(window, ${data}, ${portrait.toString()})
`
}

export function capiPage() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' file:; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
  <title>Capi</title>
  <link rel="icon" href="data:,">
  <style>
    html,body,main { margin:0; height:100%; overflow:hidden; background:#f6f5ef }
    canvas { display:block }
  </style>
  <script defer src="./p5.min.js"></script>
  <script defer src="./greeting.js"></script>
  <script defer src="./capi.js"></script>
</head>
<body><main></main></body>
</html>
`
}
