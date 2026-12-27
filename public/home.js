import { gazeFor, portrait, species } from './animals.js'
import { starterAnimal } from './starter.js'
import { press, paper } from './press.js'
import { language, L } from './i18n.js'
import { settings } from './settings.js'

const library = 'https://zoo-mcp-library.vercel.app/mcp'
document.documentElement.lang = language()
document.title = L('Zoo · MCP Library', 'Zoo · MCP 动物库')
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const handle = new URLSearchParams(location.hash.slice(1)).get('creator') || 'suhan1996'
let visitor = { name: 'Capybara', species: 'capybara', color: species.capybara[1] },
  author = 'suhan1996',
  endpoint = library
fetch('/creators.json', { credentials: 'omit' })
  .then((r) => r.json())
  .then((list) => {
    const entry = list.find((a) => a.author.handle === handle)
    if (!entry) return
    author = entry.author.handle
    visitor = entry.animal
    if (author !== 'suhan1996') endpoint = library + '/creator_' + author
  })
  .catch(() => {})

new window.p5((p) => {
  const state = { theme: paper, landing: true }
  let c,
    ui,
    copyRect,
    menu,
    guest,
    pet,
    pointer,
    petting = 0,
    feedback = 0,
    copiedForChat = false,
    joy = -5
  const order = ['copy', 'chatgpt', 'settings', 'guest', 'pet']
  const chat = () => copy(true)
  const inside = (rect, x, y) =>
    rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h
  const over = (a, x, y) => a && Math.hypot(x - a.x, y - a.y) < a.d * 0.59
  async function copy(forChat = false) {
    const value = forChat
      ? L(
          `Open ${endpoint} in the built-in browser. If unavailable, give me a link to play.`,
          `请用内置浏览器打开 ${endpoint} 。如果没有内置浏览器，请给我可以直接玩的链接。`,
        )
      : endpoint
    try {
      await navigator.clipboard.writeText(value)
      copiedForChat = forChat
      feedback = performance.now() + 1950
    } catch {
      window.prompt(
        forChat ? L('Copy for ChatGPT', '复制给 ChatGPT') : L('Copy MCP link', '复制 MCP 链接'),
        value,
      )
    }
  }
  p.setup = () => {
    p.pixelDensity(Math.min(devicePixelRatio || 1, 2))
    const canvas = p.createCanvas(innerWidth, innerHeight).elt
    p.frameRate(still ? 12 : 40)
    c = p.drawingContext
    ui = press(p, state)
    menu = settings(p, ui, state)
    canvas.tabIndex = 0
    canvas.setAttribute('role', 'application')
    canvas.addEventListener('focus', () => (state.focus = canvas.matches(':focus-visible') ? 'copy' : ''))
    canvas.addEventListener('blur', menu.close)
    canvas.addEventListener('keydown', (e) => {
      if (menu.keydown(e)) return
      if (e.key === 'Tab') {
        const next = order[order.indexOf(state.focus) + (e.shiftKey ? -1 : 1)]
        if (!next) return
        e.preventDefault()
        state.focus = next
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        if (state.focus === 'guest') location.assign('/@' + author)
        else if (state.focus === 'pet') joy = performance.now() / 1000
        else if (state.focus === 'chatgpt') void chat()
        else void copy()
      }
    })
    const track = (e) => {
      state.focus = null
      if (!state.settings && e.type === 'pointermove' && pointer && !still && over(guest, e.clientX, e.clientY)) {
        const travel = Math.hypot(e.clientX - pointer[0], e.clientY - pointer[1])
        petting = Math.min(1, petting + Math.min(travel, 40) * 0.005)
      }
      pointer = [e.clientX, e.clientY]
    }
    const release = () => (pointer = null)
    canvas.addEventListener('pointerdown', track)
    canvas.addEventListener('pointermove', track)
    canvas.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') release()
    })
    canvas.addEventListener('pointercancel', release)
    canvas.addEventListener('pointerleave', release)
    window.addEventListener('blur', release)
    canvas.addEventListener('click', (e) => {
      const hit = ui.find(e.clientX, e.clientY)
      if (hit) hit.fn()
      else if (inside(copyRect, e.clientX, e.clientY)) void copy()
      else if (over(guest, e.clientX, e.clientY)) location.assign('/@' + author)
      else if (over(pet, e.clientX, e.clientY)) joy = performance.now() / 1000
    })
  }
  p.windowResized = () => p.resizeCanvas(innerWidth, innerHeight)
  p.draw = () => {
    const w = p.width,
      h = p.height,
      now = performance.now(),
      t = still ? 0 : now / 1000
    const mobile = w < 610 && h > w,
      margin = Math.min(52, w * 0.05, h * 0.063)
    const logo = Math.max(22, Math.min(w * 0.054, h * 0.056, 55))
    const [mx, my] = pointer || [-1, -1]
    c.fillStyle = paper.paper
    c.fillRect(0, 0, w, h)
    ui.logo(margin, margin, logo, t)
    const focus = state.focus
    const copyName = L('Copy Zoo MCP link', '复制 Zoo MCP 链接') + ' ' + endpoint
    const targetW = Math.min(w - 2 * margin, 580)
    const bottom = h - Math.min(75, Math.max(23, h * 0.078))
    const left = (w - targetW) / 2
    const fontW = ui.width(endpoint, 18, 450, true)
    const font = Math.min(18, (18 * (targetW - 34)) / fontW)
    const lines = font < 11 ? endpoint.replace('/mcp', '\n/mcp').split('\n') : [endpoint]
    const dy = lines.length === 2 ? 19 : 0
    const baseline = bottom - 24 - dy
    copyRect = { x: left - 6, y: baseline - 53, w: targetW + 12, h: 86 + dy }
    const d = mobile
      ? Math.min(w * 0.35, (baseline - logo - margin) * 0.24)
      : Math.min(w * 0.182, (baseline - logo - margin) * 0.45, 308)
    const center = logo + margin + (baseline - 63 - logo - margin) * 0.46
    const gap = mobile ? w * 0.16 : Math.min(w * 0.158, 260)
    pet = {
      x: w * 0.5 - gap + d * 0.054 * Math.sin(0.64 * t),
      y: center - (mobile ? d * 0.92 : d * 0.18) + d * 0.03 * Math.cos(0.63 * t),
      d,
    }
    guest = {
      x: w * 0.5 + gap + d * 0.05 * Math.cos(0.53 * t),
      y: center + (mobile ? d * 0.83 : d * 0.14) + d * 0.042 * Math.sin(0.72 * t),
      d: d * (visitor.species === 'capybara' ? 1.055 : 0.89),
    }
    petting = Math.max(0, petting - p.deltaTime / 1250)
    for (const [a, who] of [
      [pet, starterAnimal],
      [guest, visitor],
    ]) {
      const track = pointer && !state.settings
      const gaze = gazeFor(who, track ? mx - a.x : null, track ? my - a.y : null, a.d, t)
      const reaction = a === guest ? petting : Math.max(0, 1 - (now / 1000 - joy))
      portrait(p, who, a.x, a.y, a.d, t, gaze, reaction)
      const active = focus ? focus === (a === guest ? 'guest' : 'pet') : over(a, mx, my)
      if (!state.settings && active)
        ui.label(who.name, a.x, a.y + a.d * 0.62 + 14, mobile ? 12 : 13, {
          mono: true,
          align: 'center',
          color: paper.spot,
        })
    }
    ui.reset()
    const copied = feedback > now
    const chatCopied = copied && copiedForChat
    if (!state.settings)
      ui.word(
        chatCopied ? L('Paste into ChatGPT', '粘贴到 ChatGPT') : L('Copy for ChatGPT', '复制给 ChatGPT'),
        left + targetW,
        baseline - 36,
        chat,
        {
          key: 'chatgpt',
          size: 14,
          align: 'right',
          color: chatCopied ? paper.spot : paper.ink,
        },
      )
    const hot = !state.settings && !ui.find(mx, my) && inside(copyRect, mx, my)
    const linkCopied = copied && !copiedForChat
    const ink = hot || linkCopied || focus === 'copy' ? paper.spot : paper.ink
    ui.label(
      linkCopied ? L('Copied', '已复制') : L('Paste into Codex', '粘贴到 Codex'),
      left,
      baseline - 36,
      14,
      {
        weight: 540,
        color: linkCopied ? ink : paper.muted,
      },
    )
    lines.forEach((line, i) =>
      ui.label(line, left, baseline + i * dy, Math.max(11, font), { mono: true, weight: 450, color: ink }),
    )
    ui.rule(left, bottom, left + targetW, bottom, ink, 1.2)
    c.save()
    c.translate(left + targetW - 12, baseline)
    c.strokeStyle = ink
    c.lineWidth = 1.6
    c.lineJoin = 'round'
    if (linkCopied) c.stroke(new Path2D('M-8 0L-2 6L9 -7'))
    else {
      c.strokeRect(-4, -5, 12, 14)
      c.stroke(new Path2D('M-7 5H-9V-10H3V-8'))
    }
    c.restore()

    menu.draw(w - margin, margin + logo / 2)
    const hit = ui.find(mx, my)
    state.hover = hit?.key
    const link = hit ? hit.key !== 'outside' : hot || over(guest, mx, my) || over(pet, mx, my)
    p.canvas.style.cursor = link ? 'pointer' : 'default'
    const description = { guest: visitor.name, pet: starterAnimal.name }[focus] || copyName
    ui.finish(state.settings ? menu.title : description)
  }
})
