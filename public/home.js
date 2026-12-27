import { gazeFor, portrait, species } from './animals.js'
import { starterAnimal } from './starter.js'
import { paper } from './press.js'
import { language, L } from './i18n.js'
import { site } from './origins.js'
import { chatPrompt } from './design.js'

const library = site + '/mcp'
document.documentElement.lang = language()
document.title = L('Zoo · MCP Library', 'Zoo · MCP 动物库')
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const handle = new URLSearchParams(location.hash.slice(1)).get('creator') || 'suhan1996'
// The landing scene and the viewer share their canvas and settings drawer.
export function landing(p, ui, state, menu) {
  const c = p.drawingContext
  let guest,
    pet,
    pointer,
    petting = 0,
    feedback = 0,
    copiedForChat = false,
    joy = -5
  let endpoint = library
  const over = (a, x, y) => a && Math.hypot(x - a.x, y - a.y) < a.d * 0.59
  async function copy(forChat = false) {
    const value = forChat ? chatPrompt(endpoint) : endpoint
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
  return function draw() {
    const entry = state.library?.animals.find((item) => item.author?.handle === handle)
    const author = entry?.author.handle || 'suhan1996'
    endpoint = author === 'suhan1996' ? library : library + '/creator_' + author
    const visitor = entry || { name: 'Capybara', species: 'capybara', color: species.capybara[1] }
    const mine = state.me?.pet ?? starterAnimal
    const w = p.width,
      h = p.height,
      now = performance.now(),
      t = still ? 0 : now / 1000
    const mobile = w < 610 && h > w,
      margin = Math.min(52, w * 0.05, h * 0.063)
    const logo = Math.max(22, Math.min(w * 0.054, h * 0.056, 55))
    const mx = state.mx ?? -1,
      my = state.my ?? -1
    c.fillStyle = paper.paper
    c.fillRect(0, 0, w, h)
    ui.logo(margin, margin, logo, t)
    const focus = state.focus
    const copyName = L('Copy Zoo MCP link', '复制 Zoo MCP 链接') + ' ' + endpoint
    const targetW = Math.min(w - 2 * margin, 580)
    const bottom = h - Math.min(75, Math.max(52, h * 0.078))
    const left = (w - targetW) / 2
    const fontW = ui.width(endpoint, 18, 450, true)
    const font = Math.min(18, (18 * (targetW - 34)) / fontW)
    const lines = font < 11 ? endpoint.replace('/mcp', '\n/mcp').split('\n') : [endpoint]
    const dy = lines.length === 2 ? 19 : 0
    const baseline = bottom - 24 - dy
    ui.hit('copy', copyName, left - 6, baseline - 53, targetW + 12, 86 + dy, () => copy())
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
    if (!state.settings && pointer && !still && over(guest, mx, my)) {
      const travel = Math.hypot(mx - pointer[0], my - pointer[1])
      petting = Math.min(1, petting + Math.min(travel, 40) * 0.005)
    }
    pointer = state.mx == null ? null : [mx, my]
    petting = Math.max(0, petting - p.deltaTime / 1250)
    for (const [a, who] of [
      [pet, mine],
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
          color: paper.muted,
        })
    }
    for (const a of [guest, pet]) {
      const radius = a.d * 0.55
      const isPet = a === pet
      ui.hit(
        isPet ? 'pet' : 'guest',
        isPet ? mine.name : visitor.name,
        a.x - radius,
        a.y - radius,
        2 * radius,
        2 * radius,
        () => {
          if (isPet) joy = performance.now() / 1000
          else location.assign('/@' + author)
        },
      )
    }
    const copied = feedback > now
    const chatCopied = copied && copiedForChat
    if (!state.settings)
      ui.word(
        chatCopied ? L('Paste into ChatGPT', '粘贴到 ChatGPT') : L('Copy for ChatGPT', '复制给 ChatGPT'),
        left + targetW,
        baseline - 36,
        () => copy(true),
        {
          key: 'chatgpt',
          size: 14,
          align: 'right',
          color: chatCopied ? paper.spot : paper.ink,
        },
      )
    const hot = !state.settings && ui.find(mx, my)?.key === 'copy'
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

    if (!state.settings) {
      ui.word(
        L('ChatGPT Free guide', 'ChatGPT 免费版指南'),
        left + targetW,
        bottom + 27,
        () => location.assign('/viewer.html?chatgpt'),
        { size: 14, align: 'right', color: paper.muted, arrow: true },
      )
      if (!mobile && targetW > 330) {
        const title = L('Download Zoo.html', '下载 Zoo.html')
        const width = ui.word(title, left, bottom + 27, () => location.assign('/Zoo.html'), {
          key: 'download',
          size: 14,
          color: paper.muted,
          pad: 20,
        })
        ui.glyph(
          'save',
          left + width + 13,
          bottom + 26,
          14,
          [state.hover, state.focus].includes('download') ? paper.spot : paper.muted,
        )
      }
    }
    menu.draw(w - margin, margin + logo / 2)
    return copyName
  }
}
