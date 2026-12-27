import { deviceLanguage } from '../public/i18n.js'
import { gazeFor, portrait, species as speciesMap } from '../public/animals.js'
import { isCreatorName } from '../public/author.js'
import { sameAppearance, starterAnimal, upgradeStarter } from '../public/starter.js'

// This function travels in capi.js. Keep it self-contained and pass the
// renderer as an argument so a bundler can rename either function.
function install(p, animal, paint, kinds, reserved, starter, detectLanguage, gaze, upgrade, same) {
  const lang = detectLanguage(p.navigator)
  if (p.document?.documentElement) p.document.documentElement.lang = lang
  Object.freeze(animal)
  // Older folders used 'follow' for Capybara and for RSS-only animals.
  const hasAnimal = (handle) => ['adopt', 'follow'].includes(p.zooSubscriptions?.['creator_' + handle])
  const hasCapybara = !p.zooSubscriptions || hasAnimal('suhan1996')
  const other = upgrade(p.zooPet, starter)
  const valid =
    typeof other?.name === 'string' &&
    other.name.trim() &&
    /^[\p{L}\p{M}\p{N} _·-]{1,12}$/u.test(other.name) &&
    !reserved(other.name) &&
    kinds.includes(other.species) &&
    /^#[0-9a-f]{6}$/i.test(other.color)
  // A standalone capi.js sketch has no personal file. The downloaded viewer does.
  const invalid = !valid && (!hasCapybara || p.document?.querySelector('script[src="./mine.js"]'))
  const mine = valid
    ? { name: other.name, species: other.species, color: other.color, sketch: other.sketch }
    : invalid
      ? starter
      : null
  const adopted = (p.zooDirectory || [])
    .filter(({ author }) => author.handle !== 'suhan1996' && hasAnimal(author.handle))
    .filter((card) => !(mine && card.author.handle === 'zoo-milo' && same(mine, card.animal)))
    .map((card) => card.animal)
  const animals = [hasCapybara && animal, mine, ...adopted].filter(Boolean)
  const warning = invalid
    ? lang === 'zh'
      ? '请检查 mine.js，名字限 1–12 字，不含表情'
      : 'Check mine.js · 1–12 characters, no emoji'
    : ''
  let greetedAt = -Infinity
  p.greetCapi = () => {
    if (hasCapybara) greetedAt = p.performance.now()
  }
  function checkHash() {
    if (p.location.hash === '#greet') p.greetCapi()
  }
  p.addEventListener('hashchange', checkHash)
  p.setup = () => {
    p.pixelDensity(Math.min(p.devicePixelRatio || 1, 2))
    p.createCanvas(p.windowWidth, p.windowHeight).elt.setAttribute(
      'aria-label',
      [mine?.name, hasCapybara && animal.name, ...adopted.map((a) => a.name), warning]
        .filter(Boolean)
        .join(' / ') || 'Zoo',
    )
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
        gazeX: Number.isFinite(v?.gazeX) ? read(v.gazeX, -1, 1) : undefined,
        gazeY: Number.isFinite(v?.gazeY) ? read(v.gazeY, -1, 1) : undefined,
      }
    } catch {
      // A broken local gesture should leave Capybara breathing normally.
      return {}
    }
  }
  p.draw = () => {
    const now = p.performance.now()
    const t = now / 1000
    const { lift = 0, tilt = 0, joy = 0, gazeX, gazeY } = pose((now - greetedAt) / 1000)
    const vertical = p.height > p.width * 1.18
    const size =
      mine && hasCapybara
        ? Math.min(p.width * (vertical ? 0.34 : 0.23), p.height * (vertical ? 0.19 : 0.29), 300)
        : Math.min(p.width * 0.44, p.height * 0.32, 350)
    const tracking = p.mouseX > 0 && p.mouseX < p.width && p.mouseY > 0 && p.mouseY < p.height
    const c = p.drawingContext
    c.fillStyle = '#f6f5ef'
    c.fillRect(0, 0, p.width, p.height)
    c.font = '500 13px Menlo, Consolas, monospace'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (warning) {
      c.fillStyle = '#171715'
      c.fillText(warning, p.width / 2, p.height - 32, p.width - 24)
    }
    function drawPet(pet, x, y, diameter, maxWidth = p.width) {
      const owner = pet === animal
      const cy = owner ? y - lift * diameter : y
      const look = gaze(pet, tracking ? p.mouseX - x : null, tracking ? p.mouseY - cy : null, diameter, t)
      if (owner) {
        c.save()
        c.translate(x, cy)
        c.rotate(tilt)
        const greeting = gazeX != null || gazeY != null
        const eyes = greeting ? { x: gazeX ?? look.x, y: gazeY ?? look.y, attention: 1 } : look
        paint(p, pet, 0, 0, diameter, t, eyes, joy)
        c.restore()
      } else {
        paint(p, pet, x, y, diameter, t, look)
      }
      if (look.attention === 1) {
        c.fillStyle = '#171715'
        c.fillText(pet.name, x, cy + diameter * 0.61 + 14, maxWidth)
      }
    }
    if (adopted.length) {
      const count = animals.length
      const columns = Math.min(count, Math.max(1, Math.round(Math.sqrt((count * p.width) / p.height))))
      const dx = p.width / columns
      const dy = (p.height - (warning ? 44 : 0)) / Math.ceil(count / columns)
      const diameter = Math.max(1, Math.min(dx * 0.63, (dy - 28) * 0.6, 260))
      animals.forEach((pet, i) => {
        const row = Math.floor(i / columns)
        const length = Math.min(columns, count - row * columns)
        const x = p.width / 2 + dx * ((i % columns) - (length - 1) / 2)
        const y = dy * (row + 0.5) - 10 + diameter * 0.03 * Math.sin(t + i * 2)
        drawPet(pet, x, y, diameter, dx * 0.9)
      })
      return
    }
    if (!hasCapybara) {
      if (mine) drawPet(mine, p.width * 0.5, p.height * 0.47, size)
      return
    }
    const x = p.width * (!mine ? 0.5 : vertical ? 0.64 : 0.665) + size * 0.036 * Math.sin(t * 0.62)
    const y = p.height * (!mine ? 0.47 : vertical ? 0.67 : 0.52) + size * 0.022 * Math.cos(t * 0.92)
    drawPet(animal, x, y, size)
    if (mine) {
      const px = p.width * (vertical ? 0.375 : 0.33) + size * 0.055 * Math.sin(t * 0.52)
      const py = p.height * (vertical ? 0.33 : 0.43) + size * 0.05 * Math.cos(t * 0.6)
      drawPet(mine, px, py, size * 0.97)
    }
  }
}

export function capiSketch({ name, species, color }) {
  const data = JSON.stringify({ name, species, color })
  return `// Zoo / Capybara / p5.js
;(${install.toString()})(window, ${data}, ${portrait.toString()}, ${JSON.stringify(Object.keys(speciesMap))}, ${isCreatorName.toString()}, ${JSON.stringify(starterAnimal)}, ${deviceLanguage.toString()}, ${gazeFor.toString()}, ${upgradeStarter.toString()}, ${sameAppearance.toString()})
`
}

export function capiPage() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' file:; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
  <title>Zoo</title>
  <link rel="icon" href="data:,">
  <style>
    html,body,main { margin:0; height:100%; overflow:hidden; background:#f6f5ef }
    canvas { display:block }
  </style>
  <script defer src="./p5.min.js"></script>
  <script defer src="./mine.js"></script>
  <script defer src="./subscriptions.js"></script>
  <script defer src="./directory.js"></script>
  <script defer src="./greeting.js"></script>
  <script defer src="./artist.js"></script>
  <script defer src="./capi.js"></script>
</head>
<body><main></main></body>
</html>
`
}
