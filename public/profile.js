// Public creator pages read only the reviewed, static directory. Viewing a
// profile does not register a visitor, poll the park, or contact a linked site.
import { gazeFor, portrait, species } from './animals.js'
import { callAnimal } from './companion.js'
import { press, paper } from './press.js'
import { mailHref } from './author.js'
import { language, L, toggleLanguage } from './i18n.js'

const handle = location.pathname.slice(2).replace(/\/$/, '').toLowerCase()
document.documentElement.lang = language()
document.title = L('Zoo · Creator', 'Zoo · 作者主页')
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const { ink, muted, spot } = paper
const state = { theme: paper }
let record,
  ui,
  audio,
  lastCall = -2000,
  copyMessage = '',
  clearMessage
let message = L('Loading…', '正在读取…')

fetch('/creators.json', { credentials: 'omit' })
  .then(async (r) => {
    const creators = await r.json()
    record = creators.find(({ author }) => author.handle.toLowerCase() === handle)
    if (location.hostname === '127.0.0.1' && r.headers.get('X-Zoo-Directory') !== 'current') {
      const saved = JSON.parse(localStorage.getItem('zoo:directory') || '[]')
      record = saved.find(({ author }) => author.handle.toLowerCase() === handle) || record
    }
    if (record) document.title = record.author.name + ' × ' + record.animal.name + L(' — Zoo', ' · Zoo 作者主页')
    else message = L('Profile not found', '未找到作者主页')
  })
  .catch(() => {
    message = L('Unable to load profile', '暂时无法读取主页')
  })

async function copy() {
  try {
    await navigator.clipboard.writeText('https://zoo-mcp-library.vercel.app/@' + record.author.handle)
    copyMessage = L('Link copied', '已复制链接')
  } catch {
    copyMessage = L('Use address bar', '请从地址栏复制')
  }
  clearTimeout(clearMessage)
  clearMessage = setTimeout(() => {
    copyMessage = ''
  }, 2000)
}

function call() {
  if (performance.now() - lastCall < 600) return
  lastCall = performance.now()
  if (!window.AudioContext) return
  audio ??= new AudioContext()
  audio
    .resume()
    .then(() => callAnimal(audio, record.animal))
    .catch(() => {})
}

// Long contact addresses and multilingual bios can wrap without truncation.
function wrap(text, max, size, weight = 500) {
  const lines = []
  let row = ''
  for (const word of text.split(/(\s+)/u)) {
    if (row && ui.width(row + word, size, weight) > max) {
      lines.push(row.trimEnd())
      row = ''
    }
    if (!row && !word.trim()) continue
    for (const char of word) {
      if (ui.width(row + char, size, weight) > max && row) {
        lines.push(row)
        row = ''
      }
      row += char
    }
  }
  if (row) lines.push(row.trimEnd())
  return lines
}

new window.p5((p) => {
  let cursor, layout, current
  const where = (event) => {
    const rect = p.canvas.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }
  p.setup = () => {
    p.pixelDensity(Math.min(window.devicePixelRatio, 2))
    p.createCanvas(innerWidth, innerHeight)
    p.frameRate(still ? 12 : 30)
    ui = press(p, state)
    const canvas = p.canvas
    canvas.tabIndex = 0
    canvas.setAttribute('role', 'application')
    const track = ({ clientX, clientY }) => {
      state.focus = ''
      cursor = { clientX, clientY }
    }
    const release = () => (cursor = null)
    canvas.addEventListener('pointerdown', track)
    canvas.addEventListener('pointermove', track)
    canvas.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') release()
    })
    canvas.addEventListener('pointercancel', release)
    canvas.addEventListener('pointerleave', release)
    window.addEventListener('blur', release)
    canvas.addEventListener('click', (e) => {
      const { x, y } = where(e)
      ui.find(x, y)?.fn()
    })
    canvas.addEventListener('blur', () => {
      state.focus = ''
    })
    canvas.addEventListener('keydown', (e) => {
      const i = ui.regions.findIndex((r) => r.key === state.focus)
      if (e.key === 'Tab') {
        const target = ui.regions[i + (e.shiftKey ? -1 : 1)]
        if (!target) return
        e.preventDefault()
        state.focus = target.key
        const y = canvas.getBoundingClientRect().top + target.y
        if (y < 0 || y + target.h > innerHeight) window.scrollBy(0, y - innerHeight / 3)
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        ui.regions[i]?.fn()
      }
    })
  }

  function compose() {
    const { author, animal } = record
    const slim = innerWidth < 800
    const pad = slim ? Math.min(36, Math.round(innerWidth * 0.06)) : Math.round(innerWidth * 0.043)
    const room = Math.min(innerWidth - pad * 2, 1160)
    const right = (innerWidth + room) / 2
    const width = slim ? Math.min(room, 490) : Math.round(room * 0.475)
    const x = slim ? (innerWidth - width) / 2 : right - width
    const nameSize = Math.min(slim ? 54 : 90, width * 0.17)
    const name = wrap(author.name, width, nameSize, 600)
    const bioSize = slim ? 16 : 19
    const bio = wrap(author.bio, width, bioSize)
    const type = slim ? 18 : 21
    const spacing = slim ? 54 : 63
    const rows = author.links.map(({ title, url }) => ({
      title,
      open: () => window.open(url, '_blank', 'noopener,noreferrer'),
    }))
    if (author.email) rows.push({ title: author.email, open: () => location.assign(mailHref(author.email)) })
    for (const row of rows) {
      row.lines = wrap(row.title, width - 38, type)
      row.height = spacing + (row.lines.length - 1) * (type + 5)
    }
    const top = slim ? 72 : 112
    const head = 33 + name.length * nameSize + 9 + bio.length * (bioSize + 6) + (slim ? 22 : 32)
    const section = head + rows.reduce((n, row) => n + row.height, 0) + spacing + (slim ? 20 : 26)
    const gap = slim ? 36 : 70
    const space = Math.max(0, innerHeight - top - section - gap)
    const figure = slim ? Math.min(300, Math.max(192, space)) : Math.max(section, space + section)
    const height = Math.max(innerHeight, top + (slim ? section + figure : figure) + gap)
    const mid = (top + height - gap) / 2
    const start = slim ? mid + (figure - section) / 2 : mid - section / 2
    const cx = slim ? innerWidth / 2 : (innerWidth - room) / 2 + room * 0.218
    const cy = slim ? start - figure / 2 - 15 : mid - 22
    const size = slim
      ? Math.min(width * 0.52, (figure - 52) * 0.66)
      : Math.min(room * 0.282, (figure - 98) * 0.67)
    p.resizeCanvas(innerWidth, Math.ceil(height), true)
    const description = [author.name, animal.name, author.bio, ...rows.map((r) => r.title)].join(' · ')
    return {
      slim,
      pad,
      width,
      x,
      nameSize,
      name,
      bio,
      bioSize,
      type,
      spacing,
      rows,
      start,
      head,
      cx,
      cy,
      size,
      description,
    }
  }
  p.windowResized = () => {
    layout = null
    if (!record) p.resizeCanvas(innerWidth, innerHeight, true)
  }
  p.draw = () => {
    if (record && !layout) layout = compose()
    // The canvas can scroll underneath a stationary pointer.
    const pointer = cursor && where(cursor)
    const { label, rule, glyph, word, hit, box } = ui
    const t = still ? 0 : p.millis() / 1000
    const slim = innerWidth < 800
    const pad = layout?.pad || 24
    const bar = slim ? 37 : 56
    const logo = slim ? 27 : 39
    p.background(paper.paper)
    ui.reset()
    ui.logo(pad, bar - logo / 2, logo, t)
    hit('home', L('Zoo home', 'Zoo 首页'), pad, bar - 24, logo * 3.2, 48, () => location.assign('/'))
    if (record) {
      const copyLabel = p.width < 320 ? L('Copy link', '复制链接') : L('Copy profile link', '复制主页链接')
      word(copyMessage || copyLabel, p.width - pad - 56, bar, copy, {
        key: 'copy',
        align: 'right',
        size: slim ? 14 : 16,
      })
    }
    const languageX = p.width - pad - 14
    const active = hit(
      'language',
      L('Switch to Chinese', '切换为英文'),
      languageX - 22,
      bar - 22,
      44,
      44,
      toggleLanguage,
    )
    label(L('中文', 'EN'), languageX, bar, slim ? 14 : 15, { align: 'center', color: active ? spot : muted })
    if (!record) {
      label(message, innerWidth / 2, innerHeight / 2, 20, { align: 'center' })
      word(L('Open Zoo', '进入 Zoo'), innerWidth / 2, innerHeight / 2 + 55, () => location.assign('/'), {
        align: 'center',
        arrow: true,
      })
    } else {
      const { author, animal } = record
      const { width, x, nameSize, name, bio, bioSize, type, spacing, rows, start, head, cx, cy, size } = layout
      const captionY = cy + size * (animal.species === 'capybara' ? 0.64 : 0.79) + 10
      const sound = L('Hear ', '听听') + animal.name + L('', '的叫声')
      const hot = hit(
        'voice',
        sound,
        cx - size * 0.79,
        cy - size * 0.73,
        size * 1.58,
        captionY - cy + size * 0.73 + 17,
        call,
      )
      const joy = Math.max(0, 1 - (performance.now() - lastCall) / 750)
      const gaze = still
        ? { x: 0, y: 0 }
        : gazeFor(animal, pointer ? pointer.x - cx : null, pointer ? pointer.y - cy : null, size, t)
      portrait(p, animal, cx, cy, size, t, gaze.x, gaze.y, still ? 0 : joy)
      const caption =
        author.handle === 'suhan1996' || animal.sketch
          ? animal.name
          : animal.name + '   /   ' + species[animal.species][language() === 'zh' ? 0 : 2]
      const capWidth = Math.min(ui.width(caption, 12, 500, true), width - 42)
      glyph('sound', cx - capWidth / 2 - 15, captionY, 16, hot || joy ? spot : ink)
      label(caption, cx - capWidth / 2 + 4, captionY, 12, {
        mono: true,
        max: width - 42,
        color: hot ? spot : ink,
      })
      label('@' + author.handle, x, start + 7, 13, { mono: true, color: muted, max: width })
      let y = start + 33
      for (const line of name) {
        label(line, x - 2, y + nameSize * 0.46, nameSize, { weight: 600 })
        y += nameSize
      }
      y += 9
      for (const line of bio) {
        label(line, x, y + (bioSize + 6) / 2, bioSize)
        y += bioSize + 6
      }
      y = start + head
      rule(x, y, x + width, y, ink)
      for (const [index, row] of rows.entries()) {
        const hover = hit('link' + index, row.title, x, y, width, row.height, row.open)
        const color = hover ? spot : ink
        row.lines.forEach((line, i) => label(line, x, y + spacing / 2 + i * (type + 5), type, { color }))
        glyph('out', x + width - 13, y + row.height / 2, 22, color)
        y += row.height
        rule(x, y, x + width, y)
      }
      y += slim ? 20 : 26
      const meet = L('Meet ' + animal.name + ' in Zoo', '去 Zoo 见 ' + animal.name)
      const enter = hit('meet', meet, x, y, width, spacing, () =>
        location.assign('/viewer.html#creator=' + author.handle),
      )
      box(x, y, width, spacing, enter ? spot : ink)
      label(meet, x + 18, y + spacing / 2, type - 1, { max: width - 68, color: paper.paper })
      glyph('right', x + width - 28, y + spacing / 2, 24, paper.paper)
    }
    current = pointer && ui.find(pointer.x, pointer.y)
    state.hover = current?.key
    p.canvas.style.cursor = current ? 'pointer' : 'default'
    ui.finish(layout?.description || message)
  }
})
