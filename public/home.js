import { gazeFor, portrait, species } from './animals.js'
import { starterAnimal } from './starter.js'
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
  copying = false,
  copiedAt = -Infinity
button.addEventListener('click', async () => {
  if (copying) return
  copying = true
  clearTimeout(reset)
  try {
    await navigator.clipboard.writeText(prompt.textContent)
    copiedAt = performance.now()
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

// The portraits react to the pointer and a successful copy. They never open
// a profile, start the viewer or read the visitor's saved animals.
const animals = document.getElementById('animals')
const capybara = { name: 'Capybara', species: 'capybara', color: species.capybara[1] }
function preview(p) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  let ui
  const height = () => animals.offsetTop + animals.offsetHeight
  p.setup = () => {
    p.pixelDensity(Math.min(2, devicePixelRatio))
    p.createCanvas(animals.clientWidth, height())
    ui = press(p, { theme: paper })
    p.frameRate(30)
    if (still) p.noLoop()
    const resize = new ResizeObserver(() => {
      if (p.width !== animals.clientWidth || p.height !== height()) p.resizeCanvas(animals.clientWidth, height())
    })
    resize.observe(document.body)
    resize.observe(document.querySelector('main'))
  }
  p.draw = () => {
    p.clear()
    const w = p.width,
      h = animals.offsetHeight
    const margin = Math.min(52, w * 0.05, innerHeight * 0.06)
    const now = performance.now()
    const t = still ? 0 : now / 1000
    ui.logo(margin, margin, Math.max(24, Math.min(48, w * 0.06, innerHeight * 0.06)), t)
    const d = Math.min(h * 0.82, w * 0.34)
    const center = p.height - h / 2
    const joy = still ? 0 : Math.max(0, 1 - (now - copiedAt) / 900)
    function draw(pet, x, y, size) {
      const gaze = gazeFor(pet, still ? null : p.mouseX - x, still ? null : p.mouseY - y, size, t)
      portrait(p, pet, x, y, size, t, gaze, joy)
    }
    draw(starterAnimal, w / 2 - d * 0.68, center - d * 0.07, d)
    draw(capybara, w / 2 + d * 0.68, center + d * 0.035, d * 1.04)
  }
}

startFrontend('viewer', () => {
  if (window.p5) new window.p5(preview, animals)
  return () =>
    !copying && !button.classList.contains('copied') && !window.getSelection()?.containsNode(prompt, true)
})
