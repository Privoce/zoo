import { field, fieldFrameRate, petOnMove } from './field.js'
import { press, paper } from './press.js'
import { language, L } from './i18n.js'
import { setupPrompt, setupSummary } from './design.js'
import { startFrontend } from './updates.js'

const button = document.querySelector('button')
const label = button.querySelector('span')
const instruction = document.getElementById('instruction')
const details = document.querySelector('details')
const prompt = document.getElementById('prompt')
const fromDisk = location.protocol === 'file:'
// A shared creator link can preview an animal inside the local file.
const handle = new URLSearchParams(location.hash.slice(1)).get('creator')
const creator = window.zooSnapshot?.directory?.find((entry) => entry.author.handle === handle)
prompt.textContent =
  setupPrompt() +
  (creator
    ? L(
        '\nIn this file, preview #creator=' + handle + ' without adopting.',
        '\n请在这个文件内预览 #creator=' + handle + '，不要自动领养。',
      )
    : '')
document.documentElement.lang = language()
document.getElementById('summary').textContent = setupSummary()
document.getElementById('full').textContent = L('Full prompt', '完整提示词')
if (language() === 'zh') {
  document.title = 'Zoo · 在 AI 对话里开启你的动物园'
  document.querySelector('h1').textContent = '开启你的 Zoo'
  instruction.textContent = '把这段话粘贴到 AI 对话里。'
  label.textContent = '复制完整提示词'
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
    details.open = true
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
  const state = { theme: paper, t: 0, dt: 0, mx: null, my: null, still }
  // Two neighboring cells from the eight-resident Zoo grid. No saved Zoo
  // or personal data is needed to run the field on the landing page.
  const row = { count: 8 }
  let ui,
    garden,
    pressed,
    lastTime = 0

  function resize() {
    row.top = animals.offsetTop
    row.height = animals.offsetHeight
    if (p.width !== animals.clientWidth || p.height !== row.top + row.height) {
      p.resizeCanvas(animals.clientWidth, row.top + row.height, true)
    }
    if (still) p.redraw()
  }
  function target(event) {
    state.mx = event.offsetX
    state.my = animals.offsetTop + event.offsetY
    const hit = ui.find(state.mx, state.my)
    state.hover = hit?.key
    return hit?.actor
  }
  function leave() {
    pressed = null
    state.mx = state.my = state.hover = null
    if (still) p.redraw()
  }
  p.setup = () => {
    p.createCanvas(animals.clientWidth, animals.offsetTop + animals.offsetHeight)
    p.pixelDensity(Math.min(2, devicePixelRatio))
    p.frameRate(fieldFrameRate)
    ui = press(p, state)
    garden = field(p)
    garden.update({ animals: pair.map((animal, slot) => ({ ...animal, slot, id: animal.species })) })
    if (still) p.noLoop()
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(animals)
    observer.observe(document.body)
    observer.observe(document.querySelector('main'))
    animals.addEventListener('pointermove', (event) => {
      const actor = target(event)
      if (still) p.redraw()
      else if (!pressed) petOnMove(actor, event)
    })
    animals.addEventListener('pointerdown', (event) => {
      if (event.button === 0) pressed = target(event)
    })
    animals.addEventListener('pointerup', (event) => {
      if (pressed && target(event) === pressed && !still) pressed.joy = 1
      pressed = null
      if (event.pointerType === 'touch') leave()
    })
    animals.addEventListener('pointercancel', leave)
    animals.addEventListener('pointerleave', leave)
  }
  p.draw = () => {
    const now = performance.now()
    state.dt = Math.min(0.08, (now - lastTime) / 1000)
    lastTime = now
    if (!still) state.t += state.dt
    ui.reset()
    ui.box(0, 0, p.width, p.height, paper.paper)
    const actors = garden.draw(state, p.width, innerHeight, row)
    ui.fieldLogo(innerHeight)
    ui.animalTargets(actors, 1)
    state.hover = ui.find(state.mx, state.my)?.key
  }
}

function startLanding() {
  if (window.p5 && pair.every(Boolean)) new window.p5(preview, animals)
  return () =>
    !copying && !button.classList.contains('copied') && !window.getSelection()?.containsNode(prompt, true)
}

// A file preview of the landing page must never pick up a personal viewer update.
if (fromDisk) startLanding()
else startFrontend('viewer', startLanding)
