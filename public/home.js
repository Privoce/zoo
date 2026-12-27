import { field } from './field.js'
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

// Fit a fresh two-animal Zoo into the space above the prompt. Use the
// viewer's landscape layout even on mobile, without loading personal saves.
const animals = document.getElementById('animals')
const capybara = window.zooSnapshot?.directory?.find(({ author }) => author.handle === 'suhan1996')?.animal
function preview(p) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const scene = { t: 0, dt: 0, mx: null, my: null }
  let ui, garden, scale, left, top
  const height = () => animals.offsetTop + animals.offsetHeight
  function hovered() {
    if (scene.mx === null) return
    for (const actor of garden.actors.values()) {
      if (Math.hypot(scene.mx - actor.x, scene.my - actor.y) < actor.size / 2) return actor
    }
  }
  function track(event) {
    scene.mx = (event.offsetX - left) / scale
    scene.my = (event.offsetY - top) / scale
    if (still) p.redraw()
  }
  p.setup = () => {
    p.pixelDensity(Math.min(2, devicePixelRatio))
    p.createCanvas(animals.clientWidth, height())
    ui = press(p, { theme: paper })
    garden = field(p)
    garden.update({
      animals: [
        { ...starterAnimal, id: 'mine', mine: true, slot: 0 },
        { ...capybara, id: 'creator_suhan1996', slot: 1 },
      ],
    })
    p.frameRate(45)
    if (still) p.noLoop()
    const resize = new ResizeObserver(() => {
      if (p.width !== animals.clientWidth || p.height !== height()) p.resizeCanvas(animals.clientWidth, height())
    })
    resize.observe(document.body)
    resize.observe(document.querySelector('main'))
    animals.addEventListener('pointermove', track)
    animals.addEventListener('pointerleave', () => {
      scene.mx = scene.my = null
      if (still) p.redraw()
    })
    animals.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return
      track(event)
      const pet = hovered()
      if (pet && !still) pet.joy = 1
    })
  }
  p.draw = () => {
    p.clear()
    const w = p.width,
      h = animals.offsetHeight
    const margin = Math.min(52, w * 0.05, innerHeight * 0.06)
    scene.dt = still ? 0 : Math.min(p.deltaTime / 1000, 0.08)
    scene.t += scene.dt
    ui.logo(margin, margin, Math.max(24, Math.min(48, w * 0.06, innerHeight * 0.06)), scene.t)
    // Crop the empty edges of a 1200 × 800 viewer and scale both axes together.
    scale = Math.min(w / 800, (h - 16) / 380)
    left = w / 2 - 600 * scale
    top = (h - 16) / 2 - 400 * scale
    p.push()
    p.translate(left, animals.offsetTop + top)
    p.scale(scale)
    garden.draw(scene, 1200, 800)
    p.pop()
    const actor = hovered()
    if (!actor) return
    const { x, y, size, pet } = actor
    ui.label(pet.name, left + x * scale, animals.offsetTop + top + (y + size * 0.58) * scale + 12, 13, {
      mono: true,
      align: 'center',
      color: paper.muted,
    })
  }
}

startFrontend('viewer', () => {
  if (window.p5 && capybara) new window.p5(preview, animals)
  return () =>
    !copying && !button.classList.contains('copied') && !window.getSelection()?.containsNode(prompt, true)
})
