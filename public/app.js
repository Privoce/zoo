import { companions, callAnimal } from './companion.js'
import { client } from './client.js'
import { press, paper } from './press.js'
import { typing } from './typing.js'
import { field, clamp } from './field.js'
import { panels, layout } from './panels.js'

new window.p5((p) => {
  const textEntry = typing()
  const state = {
    page: '',
    drag: null,
    hover: null,
    focus: null,
    language: navigator.language.startsWith('zh') ? 'zh' : 'en',
    sound: false,
    theme: paper,
    speed: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1,
    scroll: 0,
    limit: 0,
    t: 0,
    dt: 0,
    mx: null,
    my: null,
    loading: true,
  }
  const L = (en, zh) => (state.language === 'zh' ? zh : en)
  let c,
    ui,
    garden,
    drawPanel,
    audio,
    toast,
    pressing,
    lastTime = 0
  const net = client({ change, notify })
  function call(pet, force = false) {
    if (!state.sound && !force) return
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume()
    callAnimal(audio, pet)
    const node = garden.actors.get(pet.id)
    if (node) node.joy = 1
  }
  const local = companions({
    storage: localStorage,
    show(pet, line) {
      call(pet)
      notify(pet.name + '   ' + line.text)
    },
  })
  function newConversation() {
    if (location.hash !== '#new-chat' || !state.me) return
    history.replaceState(null, '', location.pathname + location.search)
    local.conversation()
  }
  window.addEventListener('hashchange', newConversation)
  function change(data) {
    const prev = state.code === data.code ? state.park?.nearby || [] : []
    Object.assign(state, data)
    const current = data.park.nearby
    const selected = state.data?.pet?.id
    if (
      state.page === 'chat' &&
      prev.some((v) => v.target === selected && v.active) &&
      !current.some((v) => v.target === selected && v.active)
    ) {
      state.data.message = ''
      textEntry.end()
    }
    local
      .update({ ...data, language: state.language }, (id) => net.api('ability?target=' + encodeURIComponent(id)))
      .then(() => {
        newConversation()
        if (current.some((v) => v.active && !prev.some((q) => q.target === v.target && q.active)))
          local.conversation()
      })
      .catch(error)
    const pending = current.find(
      (v) => v.theirs && !v.mine && !prev.some((q) => q.target === v.target && q.theirs),
    )
    if (pending) {
      const other = data.park.animals.find((a) => a.id === pending.target)
      if (other) notify(other.name + L(' wants to talk', ' 想和你聊聊'))
    }
    garden.update(data.park, data.code)
    if (state.page === 'chat' && state.code !== 'plaza') open()
  }
  function deepLink() {
    if (!state.library) return
    const params = new URLSearchParams(location.hash.slice(1))
    if (params.has('authorize')) {
      const request = params.get('authorize')
      history.replaceState(null, '', location.pathname + location.search)
      if (/^[a-z0-9_-]{43}$/i.test(request)) open('authorize', { request })
    } else if (params.has('creator')) {
      const pet = state.library.animals.find((a) => a.author?.handle === params.get('creator'))
      if (pet) select({ ...pet, kind: 'library' })
    }
  }
  window.addEventListener('hashchange', deepLink)
  async function start(reset = false) {
    try {
      state.loading = true
      await net.start(reset)
      deepLink()
    } catch (e) {
      state.problem = e.status === 401 ? 'invalid' : 'offline'
      notify(e.message)
    } finally {
      state.loading = false
    }
  }
  function notify(s) {
    toast = { s: String(s), until: performance.now() + 3300 }
  }
  function open(page = '', data = {}) {
    if (state.page === 'other' && location.hash.startsWith('#creator='))
      history.replaceState(null, '', location.pathname + location.search)
    textEntry.end()
    state.page = page
    state.data = data
    state.scroll = state.limit = 0
    state.hover = state.focus = null
    state.error = ''
    toast = null
    if (page === 'journal' || page === 'library') use(() => net.refresh())
  }
  function error(e) {
    if (state.page) state.error = e.message
    else notify(e.message)
  }
  function use(fn, ...args) {
    try {
      Promise.resolve(fn(...args)).catch(error)
    } catch (e) {
      error(e)
    }
  }
  async function space(joined) {
    await net.space(joined)
    open()
  }
  function select(pet) {
    if (pet.mine && state.me.hasAnimal && pet.id === state.me.pet.id) open('menu')
    else open('other', { pet })
  }
  async function importFile(file) {
    await net.importFile(file)
    open()
  }
  function chooseFile() {
    const f = document.createElement('input')
    f.type = 'file'
    f.accept = '.js'
    f.onchange = () => {
      if (f.files[0]) use(importFile, f.files[0])
    }
    f.click()
  }
  function sound() {
    state.sound = !state.sound
    voiceAt = performance.now() + 45000
    const animal = state.data?.pet || state.park.animals[0]
    if (state.sound && animal) call(animal)
  }
  let voiceAt = 0,
    voiceIndex = 0
  function automaticCall() {
    if (document.hidden || !state.sound || !state.me || performance.now() < voiceAt) return
    const animals = state.park.animals
    voiceAt = performance.now() + 45000
    if (animals.length) call(animals[voiceIndex++ % animals.length])
  }
  function labels(animals) {
    const { theme } = state
    const { label, hit, width } = ui
    for (const o of animals) {
      const { pet, x, y, size } = o
      const r = size * (pet.species === 'capybara' ? 0.61 : 0.52)
      const name = pet.name
      const fs = p.width <= 720 ? 12 : 13
      const maxW = clamp(size * 1.4, 42, 125)
      const tw = Math.min(width(name, fs, 500, true), maxW)
      const y1 = y + size * (pet.species === 'frog' ? 0.64 : 0.58) + 15
      const active = state.hover === pet.id
      const col = active ? theme.spot : theme.ink
      const pair = state.park.nearby.find((a) => a.target === pet.id)
      const ax = clamp(x - tw / 2, 8, p.width - tw - 8)
      label(name, ax, y1, fs, { mono: true, color: col, max: maxW })
      if (pair?.theirs && !pair.mine) ui.point(ax - 8, y1, 3, theme.spot)
      const a = Math.min(x - r, ax - 3),
        b = Math.max(x + r, ax + tw + 3)
      hit(
        pet.id,
        name,
        a,
        y - r,
        b - a,
        y1 - y + r + 14,
        () => {
          if (pair) open('chat', { pet })
          else select(pet)
        },
        { actor: o },
      )
    }
  }
  function render() {
    const now = performance.now()
    state.dt = Math.min(0.08, (now - lastTime) / 1000)
    lastTime = now
    const { dt, theme } = state
    state.t += dt * state.speed
    automaticCall()
    ui.reset()
    const w = p.width,
      h = p.height
    c.save()
    c.fillStyle = theme.paper
    c.fillRect(0, 0, w, h)
    if (!state.me) {
      ui.logo(w / 2 - 72, h / 2 - 50, 46, state.t)
      if (!state.loading)
        ui.word(
          state.problem === 'invalid' ? L('New identity', '重新进入') : L('Reconnect', '重新连接'),
          w / 2,
          h / 2 + 45,
          () => start(state.problem === 'invalid'),
          { align: 'center', arrow: true },
        )
    } else {
      const panel = layout(w)
      const solo = state.park.animals.length === 1
      const width = state.page && panel.left && solo ? panel.left : w
      const arr = garden.draw(state, width, h)
      const margin = clamp(w * 0.04, 20, 56)
      const logoSize = clamp(Math.min(w * 0.043, h * 0.057), 24, 45)
      const logoY = Math.min(margin, h * 0.043)
      ui.logo(margin, logoY, logoSize, state.t)
      if (state.page) drawPanel(panel)
      else {
        labels(arr)
        ui.hit(
          'directory',
          L('Library', '动物库'),
          margin - 6,
          logoY - 8,
          logoSize * 3.25 + 12,
          logoSize + 16,
          () => open('library'),
        )
        if (state.code === 'plaza') {
          const x = w - margin - 10,
            y = Math.min(margin, h * 0.043) + logoSize / 2
          const hot = ui.hit('leave', L('Leave', '离开'), x - 23, y - 23, 46, 46, () => space(false))
          ui.glyph('cross', x, y, 24, hot ? theme.spot : theme.ink)
        }
      }
    }
    if (toast && now < toast.until) {
      const { s } = toast
      const tw = Math.min(w - 28, ui.width(s, 14) + 36)
      const y = h - 48
      ui.box((w - tw) / 2, y - 18, tw, 36, theme.ink)
      ui.label(s, w / 2, y, 14, { align: 'center', color: theme.paper, max: tw - 20 })
    }
    ui.finish()
    c.restore()
    const hover = ui.find(state.mx, state.my)
    state.hover = hover?.key
    p.canvas.style.cursor = pressing?.hit?.actor?.pet.mine
      ? 'grabbing'
      : hover
        ? hover.input
          ? 'text'
          : hover.actor?.pet.mine
            ? 'grab'
            : 'pointer'
        : 'default'
  }
  function boot() {
    const canvas = p.canvas
    canvas.tabIndex = 0
    canvas.setAttribute('role', 'application')
    canvas.setAttribute('aria-label', 'Zoo')
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      state.mx = e.clientX
      state.my = e.clientY
      state.focus = null
      const hit = ui.find(state.mx, state.my)
      if (!hit?.input) textEntry.end()
      canvas.setPointerCapture(e.pointerId)
      pressing = { x: state.mx, y: state.my, hit, scroll: state.scroll }
      if (hit?.actor?.pet.mine) state.drag = { id: hit.actor.pet.id }
    })
    canvas.addEventListener('pointermove', (e) => {
      state.mx = e.clientX
      state.my = e.clientY
      if (pressing) {
        const dy = e.clientY - pressing.y
        if (Math.hypot(e.clientX - pressing.x, dy) > 6) pressing.moved = true
        if (state.drag) state.drag.moved = pressing.moved
        else if (pressing.moved && state.page) state.scroll = clamp(pressing.scroll - dy, 0, state.limit)
      } else {
        const o = ui.find(e.clientX, e.clientY)?.actor
        if (o && Math.hypot(e.movementX, e.movementY) > 2) o.joy = Math.min(0.86, o.joy + 0.073)
      }
    })
    canvas.addEventListener('pointerup', (e) => {
      const start = pressing
      pressing = null
      state.drag = null
      if (!start) return
      const how = start.hit?.actor
      if (!start.moved && start.hit) {
        if (how) {
          how.joy = 1
          call(how.pet)
        }
        use(start.hit.fn, e.clientX, e.clientY)
        return
      }
      if (state.page || !state.me || !state.park.joined || !start.moved || !how?.pet.mine) return
      const x = e.clientX,
        y = e.clientY
      use(async () => {
        await net.api('move', { code: state.code, ...garden.walkTo(x, y) })
        await net.refresh()
      })
    })
    canvas.addEventListener('pointercancel', () => {
      state.drag = pressing = null
    })
    canvas.addEventListener('pointerleave', () => {
      if (!pressing) state.mx = state.my = null
    })
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        if (state.page) state.scroll = clamp(state.scroll + e.deltaY, 0, state.limit)
      },
      { passive: false },
    )
    canvas.addEventListener('dragover', (e) => e.preventDefault())
    canvas.addEventListener('drop', (e) => {
      e.preventDefault()
      const f = e.dataTransfer.files[0]
      if (f) use(importFile, f)
    })
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || textEntry.read()) return
      const list = ui.regions
      const selected = list.findIndex((item) => item.key === state.focus)
      if (e.key === 'Escape') {
        if (!state.page && state.code === 'plaza') use(space, false)
        else open()
      } else if (e.key === 'Tab') {
        e.preventDefault()
        const direction = e.shiftKey ? -1 : 1
        const next = list[(selected + direction + list.length) % list.length]
        if (next) {
          state.focus = next.key
          canvas.focus({ preventScroll: true })
        }
      } else if (e.key === 'Enter' && list[selected]) {
        const r = list[selected]
        use(r.fn, r.x + r.w, r.y + r.h / 2)
      } else if (state.page) {
        if (['ArrowDown', 'ArrowUp'].includes(e.key))
          state.scroll = clamp(state.scroll + (e.key === 'ArrowDown' ? 64 : -64), 0, state.limit)
      }
    })
  }
  p.setup = () => {
    p.createCanvas(innerWidth, innerHeight)
    p.pixelDensity(Math.min(2, devicePixelRatio))
    p.frameRate(45)
    c = p.drawingContext
    ui = press(p, state)
    garden = field(p)
    drawPanel = panels({
      p,
      state,
      local,
      ui,
      net,
      textEntry,
      open,
      select,
      space,
      notify,
      chooseFile,
      L,
      sound,
      use,
    })
    document.documentElement.lang = state.language
    boot()
    start()
  }
  p.draw = render
  p.windowResized = () => p.resizeCanvas(innerWidth, innerHeight)
}, document.querySelector('main'))
