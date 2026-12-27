import { residentSketch } from './edition.js'
import { press, paper } from './press.js'
import { language, L } from './i18n.js'
import { setupPrompt } from './design.js'
import { startFrontend } from './updates.js'

const button = document.querySelector('button')
const label = button.querySelector('span')
const instruction = document.getElementById('instruction')
const prompt = document.getElementById('prompt')
prompt.textContent = setupPrompt()
document.documentElement.lang = language()
if (language() === 'zh') {
  document.title = 'Zoo · 在 AI 对话里开启你的动物园'
  document.querySelector('h1').textContent = '开启你的动物园'
  instruction.textContent = '复制提示词，粘贴到 AI 对话里发送。'
  label.textContent = '复制提示词'
  document.getElementById('apps').textContent = '试试 Codex、Cursor 或 Claude Code。'
  document.getElementById('by').textContent = 'Zoo 来自 '
  document.getElementById('source').textContent = '开源'
  document.getElementById('local').textContent = '你的 Zoo 代码由你自己的 AI 在本机运行，不由我们运行。'
}

const action = label.textContent
const guide = instruction.textContent
let reset,
  copying = false
button.addEventListener('click', async () => {
  if (copying) return
  copying = true
  clearTimeout(reset)
  try {
    await navigator.clipboard.writeText(prompt.textContent)
    button.classList.add('copied')
    label.textContent = L('Copied', '已复制')
    instruction.textContent = L(
      'Paste the prompt into your AI chat and press Send.',
      '请粘贴到你的 AI 对话中，点击发送。',
    )
    reset = setTimeout(() => {
      button.classList.remove('copied')
      label.textContent = action
      instruction.textContent = guide
    }, 7000)
  } catch {
    button.classList.remove('copied')
    label.textContent = action
    instruction.textContent = L(
      'Copy the selected text below, then paste it into your AI chat and send it.',
      '请手动复制下方选中的提示词，粘贴到 AI 对话中并发送。',
    )
    prompt.focus()
    window.getSelection().selectAllChildren(prompt)
  } finally {
    copying = false
  }
})
button.disabled = false

const animals = document.getElementById('animals')
const pair = ['zoo-milo', 'suhan1996'].map(
  (handle) => window.zooSnapshot?.directory?.find(({ author }) => author.handle === handle)?.animal,
)

function preview(p) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const pointer = { mouseX: 0, mouseY: 0 }
  const players = pair.map((animal) => residentSketch(p, animal))
  const height = () => animals.offsetTop + animals.offsetHeight
  let ui, diameter, cy, centers, margin, logoHeight

  function layout() {
    const h = animals.offsetHeight
    // Keep the logo clear of Milo's ear on narrow tablets.
    const header = Math.max(50, animals.offsetTop)
    margin = Math.min(52, p.width * 0.05, innerHeight * 0.06, header * 0.4)
    logoHeight = Math.max(24, Math.min(48, p.width * 0.06, innerHeight * 0.06, header * 0.5))
    // Reserve room for the p5 hover captions. Scale both sketches together
    // only when the full-size pair would extend beyond the available space.
    diameter = Math.max(1, Math.min(players[0].diameter, p.width * 0.36, (h - 26) / 1.18))
    cy = Math.round(p.height - (h + 26) / 2)
    const offset = Math.round(diameter * 0.69)
    centers = [p.width / 2 - offset, p.width / 2 + offset]
  }
  function track(event) {
    pointer.mouseX = event.offsetX
    pointer.mouseY = animals.offsetTop + event.offsetY
    if (still) p.redraw()
  }
  p.setup = () => {
    p.pixelDensity(Math.min(2, devicePixelRatio))
    p.createCanvas(animals.clientWidth, height())
    ui = press(p, { theme: paper })
    p.frameRate(players[0].fps)
    layout()
    if (still) p.noLoop()
    const resize = new ResizeObserver(() => {
      if (p.width !== animals.clientWidth || p.height !== height()) {
        p.resizeCanvas(animals.clientWidth, height(), true)
      }
      layout()
      if (still) p.redraw()
    })
    resize.observe(animals)
    resize.observe(document.body)
    resize.observe(document.querySelector('main'))
    animals.addEventListener('pointermove', track)
    animals.addEventListener('pointerleave', () => {
      pointer.mouseX = pointer.mouseY = 0
      if (still) p.redraw()
    })
    animals.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return
      track(event)
      if (still) return
      players.forEach((player, i) => {
        if (Math.hypot(pointer.mouseX - centers[i], pointer.mouseY - cy) < diameter / 2) player.press()
      })
    })
  }
  p.draw = () => {
    p.clear()
    const t = still ? 0 : p.millis() / 1000
    ui.logo(margin, margin, logoHeight, t)
    players.forEach((player, i) => player.draw(centers[i], cy, diameter, pointer, t))
  }
}

startFrontend('viewer', () => {
  if (window.p5 && pair.every(Boolean)) new window.p5(preview, animals)
  return () =>
    !copying && !button.classList.contains('copied') && !window.getSelection()?.containsNode(prompt, true)
})
