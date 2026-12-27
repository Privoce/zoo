import { gazeFor, portrait, species } from './animals.js'
import { starterAnimal } from './starter.js'
import { paper } from './press.js'
import { language, L } from './i18n.js'
import { startURL } from './origins.js'
import { setupPrompt } from './design.js'

document.documentElement.lang = language()
document.title = L('Zoo · Choose your animal', 'Zoo · 选择你的动物')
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
  const over = (a, x, y) => a && Math.hypot(x - a.x, y - a.y) < a.d * 0.59
  async function copy(forChat = false) {
    const value = forChat ? setupPrompt() : startURL
    try {
      await navigator.clipboard.writeText(value)
      copiedForChat = forChat
      feedback = performance.now() + 1950
    } catch {
      window.prompt(forChat ? L('Copy AI prompt', '复制 AI 提示词') : L('Copy link', '复制链接'), value)
    }
  }
  return function draw() {
    const entry = state.library?.animals.find((item) => item.author?.handle === handle)
    const author = entry?.author.handle || 'suhan1996'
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
    const start = L('Get started', '开始体验')
    const targetW = Math.min(w - 2 * margin, 490)
    const bottom = h - Math.min(82, Math.max(62, h * 0.09))
    const left = (w - targetW) / 2
    const baseline = bottom - 32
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
    if (!state.settings) {
      const right = left + targetW
      const hot = ui.hit('start', start, left, bottom - 64, targetW, 64, () => location.assign('/start'))
      const ink = hot ? paper.spot : paper.ink
      ui.label(start, left, baseline, mobile ? 23 : 26, { weight: 550, color: ink })
      ui.glyph('right', right - 15, baseline, 30, ink)
      ui.rule(left, bottom, right, bottom, ink, 1.2)
      const copied = feedback > now
      const chatCopied = copied && copiedForChat
      const linkCopied = copied && !copiedForChat
      const y = bottom + 28
      ui.word(linkCopied ? L('Link copied', '链接已复制') : L('Copy link', '复制链接'), left, y, () => copy(), {
        key: 'copy',
        size: 14,
        color: linkCopied ? paper.spot : paper.muted,
      })
      if (!mobile && targetW > 430) {
        ui.word(L('Download Zoo.html', '下载 Zoo.html'), w / 2 - 15, y, () => location.assign('/Zoo.html'), {
          key: 'download',
          size: 14,
          align: 'center',
          color: paper.muted,
        })
      }
      ui.word(
        chatCopied ? L('Paste into your AI chat', '粘贴到 AI 对话中') : L('Copy AI prompt', '复制 AI 提示词'),
        right,
        y,
        () => copy(true),
        { key: 'chatgpt', size: 14, align: 'right', color: chatCopied ? paper.spot : paper.muted },
      )
    }
    menu.draw(w - margin, margin + logo / 2)
    return start
  }
}
