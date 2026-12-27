import { startFrontend } from './updates.js'
import { L, language } from './i18n.js'
import { localChoices } from './origins.js'
import { settings, layout } from './settings.js'
import { companions, callAnimal, stopCall } from './companion.js'
import { client } from './client.js'
import { press, paper } from './press.js'
import { typing } from './typing.js'
import { field, clamp } from './field.js'
import { pettingGesture } from './animals.js'
import { panels } from './panels.js'
import { sameAppearance } from './starter.js'
import { designPreview, readDesign, readReply, validateDesign } from './design.js'
import { previewDrafts } from './draft.js'

const startPage = Boolean(document.getElementById('start-guide'))
const landing =
  !startPage && document.querySelector('main[data-landing]') ? (await import('./home.js')).landing : null

const sketch = (p) => {
  const textEntry = typing()
  const { storage, sessionOnly } = localChoices()
  const state = {
    sessionOnly,
    page: '',
    trail: [],
    drag: null,
    hover: null,
    focus: null,
    language: language(),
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
  let c,
    ui,
    menu,
    drawHome,
    garden,
    drawPanel,
    audio,
    toast,
    pressing,
    lastTime = 0
  const net = client({ change, notify, storage })
  const drafts = previewDrafts(window)
  function call(pet, force = false) {
    if (!state.sound && !force) return
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume()
    callAnimal(audio, pet)
    const node = garden.actors.get(pet.id)
    if (node) node.joy = 1
  }
  const local = companions({
    storage,
    show(pet, line) {
      call(pet)
      notify(pet.name + '   ' + line.text)
    },
  })
  function newConversation() {
    if (!state.me) return
    if (location.hash === '#greet' && typeof window.capiGreeting === 'function') {
      history.replaceState(null, '', location.pathname + location.search)
      const capi = garden.actors.get('creator_suhan1996')
      if (capi) capi.greeting = performance.now()
      return
    }
    if (location.hash !== '#new-chat') return
    history.replaceState(null, '', location.pathname + location.search)
    local.conversation()
  }
  window.addEventListener('hashchange', newConversation)
  let pendingCreator
  function change(data) {
    Object.assign(state, data)
    garden.update(data.park)
    if (pendingCreator) showCreator()
    local
      .update({ ...data, language: state.language }, (id) => net.api('ability?target=' + encodeURIComponent(id)))
      .then(newConversation)
      .catch(error)
  }
  function previewDesign(patch) {
    const original = state.me.pet
    // A second AI reply may only describe the next change. Keep the open
    // draft, including an unsaved name, until it is closed or its base changes.
    const pending = state.page === 'design' && state.data
    const current =
      pending && !pending.busy && sameAppearance(pending.original, original) ? pending.draft : original
    const draft = designPreview(current, patch)
    // A new draft should never inherit a press on the previous Save button.
    pressing = state.drag = null
    open()
    open('design', { original, draft })
  }
  function keepPreview(d) {
    if (!drafts.keep(d, net.petRevision))
      notify(L('Draft storage unavailable. Save before refreshing.', '无法暂存草稿，刷新前请先保存。'))
  }
  function startEditing(d, session) {
    d.started = true
    d.session = session
    keepPreview(d)
    if (session && net.localFiles) {
      net.watchDraft(
        session,
        () => state.data === d && d.session === session,
        (patch) => {
          // Reconnecting must not replay a live edit over a later pasted edit.
          const message = JSON.stringify(patch)
          if (message === d.lastLive || d.busy) return
          d.lastLive = message
          updateStarter(d, patch)
        },
      )
    }
  }
  function updateStarter(d, patch) {
    if (d !== state.data || !d.starter || d.busy) return
    const draft = designPreview(d.draft, validateDesign(patch))
    // A live change must cancel a pointer press on the previous version.
    pressing = null
    d.draft = draft
    d.updated = true
    state.error = ''
    state.scroll = 0
    textEntry.end()
    d.manual = false
    toast = null
    keepPreview(d)
  }
  function deepLink() {
    if (!state.me) return
    if (location.hash.startsWith('#design=')) {
      const hash = location.hash
      history.replaceState(null, '', location.pathname + location.search)
      return use(() => previewDesign(readDesign(hash, net.petRevision)))
    }
    pendingCreator = new URLSearchParams(location.hash.slice(1)).get('creator')
    if (pendingCreator) showCreator()
  }
  function showCreator() {
    // A downloaded Zoo may first discover this animal via the catalog.
    const pet = state.library?.animals.find((a) => a.author?.handle === pendingCreator)
    if (!pet) return
    pendingCreator = null
    select({ ...pet, kind: 'library' })
  }
  window.addEventListener('hashchange', deepLink)
  function drawerPage(key) {
    if (drawHome) {
      drawHome = null
      history.replaceState(null, '', '/viewer.html?' + key)
      document.title = 'Zoo'
    }
    state.drawer = true
    if (key === 'chatgpt') open('connect')
    else if (key === 'feed') open('journal')
    else if (key === 'invite') open('invite')
    else open(key === 'mine' ? 'menu' : 'library')
  }
  async function start() {
    try {
      state.loading = true
      // Show the saved Zoo or the default animals immediately. Choosing a
      // different starter is available later from My character.
      await net.start({ deferSave: startPage || Boolean(drawHome) })
      if (sessionOnly)
        notify(L('Storage off. Changes last until you close Zoo.', '存储已关闭，更改只保留到关闭 Zoo。'))
      if (drawHome) return
      const query = new URLSearchParams(location.search)
      const entry = ['library', 'mine', 'feed', 'invite', 'chatgpt'].find((key) => query.has(key))
      if (entry) drawerPage(entry)
      // Resume before processing a new link, which may only change one field.
      if ((!entry || entry === 'mine') && (!location.hash || location.hash.startsWith('#design='))) {
        const data = drafts.restore(state.me.pet, net.petRevision)
        if (data) open('design', data)
      }
      deepLink()
    } catch (e) {
      notify(e.message)
    } finally {
      state.loading = false
    }
  }
  function notify(s, duration = 3300) {
    toast = { s: String(s), until: performance.now() + duration }
  }
  function back(toDrawer = false) {
    if ((state.page === 'other' || state.page === 'menu') && state.data.more) {
      state.data.more = false
      state.focus = 'more'
      return
    }
    const previous = state.trail.pop()
    if (!previous) {
      const restore = toDrawer && state.drawer
      open()
      if (restore) menu.restore()
      return
    }
    open(previous.page, previous.data, previous)
  }
  function open(page = '', data = {}, restore = null) {
    if (state.page === 'design' && page !== 'design') drafts.clear()
    if (state.settings) menu.close()
    pendingCreator = null
    if (!page) {
      state.trail.length = 0
      state.drawer = false
    } else if (state.page && !restore) {
      const previous = state.trail.at(-1)
      // Finishing an excerpt returns to its post.
      if (previous?.page === page && state.page === 'excerpt') return back()
      if (state.page !== page) {
        const { page, data, scroll, limit, focus } = state
        state.trail.push({ page, data, scroll, limit, focus })
      }
    }
    {
      const url = new URL(location.href)
      if (!page) {
        url.searchParams.delete('library')
        url.searchParams.delete('mine')
        url.searchParams.delete('feed')
        url.searchParams.delete('chatgpt')
        url.searchParams.delete('invite')
      }
      if (!page && url.hash.startsWith('#creator=')) url.hash = ''
      if (url.href !== location.href) history.replaceState(null, '', url)
    }
    textEntry.end()
    state.page = page
    state.data = data
    state.scroll = restore?.scroll ?? 0
    state.limit = restore?.limit ?? 0
    state.hover = null
    state.focus = restore?.focus ?? null
    state.error = ''
    toast = null
    if (page === 'design') {
      if (!data.starter) keepPreview(data)
      else if (data.started) startEditing(data, data.session)
    }
    // Opening the picker is the only trigger. Back navigation and animation
    // frames reuse the current list so they never send adoption events.
    if (page === 'library' && !restore) {
      use(async () => {
        const fresh = await net.refreshLibrary()
        if (!fresh && state.data === data)
          notify(L('Couldn’t refresh. Showing saved animals.', '暂时无法刷新，正在显示本地动物。'))
      })
    }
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
  function select(pet) {
    if (pet.yours || (pet.mine && state.me.hasAnimal && pet.id === state.me.pet.id)) open('menu')
    else open('other', { pet })
  }
  let importing = 0
  async function importFile(file) {
    importing++
    try {
      await net.importFile(file)
      open()
    } finally {
      importing--
    }
  }
  function sound() {
    state.sound = !state.sound
    voiceAt = performance.now() + 45000
    const animal = state.park?.animals[0]
    if (state.sound && animal) call(animal)
    else if (audio) stopCall(audio)
  }
  let voiceAt = 0,
    voiceIndex = 0
  function automaticCall() {
    if (document.hidden || !state.sound || !state.me || performance.now() < voiceAt) return
    const animals = state.park.animals
    voiceAt = performance.now() + 45000
    if (animals.length) call(animals[voiceIndex++ % animals.length])
  }
  function animalTargets(animals, scale) {
    const { theme } = state
    const { label, hit, width } = ui
    for (const o of animals) {
      const { pet } = o
      const x = o.x * scale
      const y = o.y * scale + (p.height * (1 - scale)) / 2
      const size = o.size * scale
      const r = size * (pet.species === 'capybara' ? 0.61 : 0.52)
      const name = pet.name
      const choose = () => select(pet)
      // Always keep the body reachable. Only a visible label extends its hit area.
      if ((state.focus || state.hover) !== pet.id) {
        hit(pet.id, name, x - r, y - r, 2 * r, 2 * r, choose, { actor: o })
        continue
      }
      const fs = p.width <= 720 ? 12 : 13
      const maxW = clamp(size * 1.4, 42, 125)
      const tw = Math.min(width(name, fs, 500, true), maxW)
      const y1 = y + size * (pet.species === 'frog' ? 0.64 : 0.58) + 15
      const ax = clamp(x - tw / 2, 8, p.width - tw - 8)
      label(name, ax, y1, fs, { mono: true, color: theme.muted, max: maxW })
      const a = Math.min(x - r, ax - 3),
        b = Math.max(x + r, ax + tw + 3)
      hit(pet.id, name, a, y - r, b - a, y1 - y + r + 14, choose, { actor: o })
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
    let homeLabel
    const drawerAmount = state.page ? 1 : menu.progress()
    if (drawHome && !state.page && (!drawerAmount || !state.me)) homeLabel = drawHome()
    else if (!state.me) {
      ui.logo(w / 2 - 72, h / 2 - 50, 46, state.t)
      if (!state.loading) ui.word(L('Retry', '重试'), w / 2, h / 2 + 45, start, { align: 'center', arrow: true })
    } else {
      const panel = layout(w)
      // Preserve dragged positions while making room for the drawer. A single
      // uniform scale avoids hiding a pet or re-solving the layout at every frame.
      const scale = panel.left ? 1 - drawerAmount * (panel.pane / w) : 1
      c.save()
      c.translate(0, (h * (1 - scale)) / 2)
      c.scale(scale, scale)
      const arr = garden.draw(state, w, h)
      c.restore()
      const margin = clamp(w * 0.04, 20, 56)
      const logoSize = clamp(Math.min(w * 0.043, h * 0.057), 24, 45)
      const logoY = Math.min(margin, h * 0.043)
      ui.logo(margin, logoY, logoSize, state.t)
      if (state.page) drawPanel(panel)
      else {
        if (!state.settings) animalTargets(arr, scale)
        menu.draw(w - margin, logoY + logoSize / 2)
      }
    }
    if (toast && now < toast.until) {
      const { s } = toast
      const tw = Math.min(w - 28, ui.width(s, 14) + 36)
      const y = h - 48
      ui.box((w - tw) / 2, y - 18, tw, 36, theme.ink)
      ui.label(s, w / 2, y, 14, { align: 'center', color: theme.paper, max: tw - 20 })
    }
    const description = state.page
      ? state.panelTitle
      : state.park?.animals.map((a) => (a.mine ? a.name + L(' (yours)', '（你的动物）') : a.name)).join(', ')
    ui.finish(state.settings ? menu.title : homeLabel || description || 'Zoo')
    c.restore()
    const hover = ui.find(state.mx, state.my)
    state.hover = hover?.key
    p.canvas.style.cursor = state.drag
      ? 'grabbing'
      : hover && hover.key !== 'outside'
        ? hover.input
          ? 'text'
          : hover.actor
            ? 'grab'
            : 'pointer'
        : 'default'
  }
  function moveFocus(key, reverse, editing = false) {
    const rows = ui.regions.filter((item) => item.key !== 'outside')
    if (!rows.length) return
    const index = rows.findIndex((item) => item.key === key)
    const start = index === -1 && reverse ? 0 : index
    const next = rows[(start + (reverse ? -1 : 1) + rows.length) % rows.length]
    if (next.panelTop != null) {
      const above = next.y - next.panelTop - 8
      const below = next.y + next.h + 8 - p.height
      state.scroll = clamp(state.scroll + (above < 0 ? above : Math.max(0, below)), 0, state.limit)
    }
    state.focus = next.key
    if (editing && next.input) use(next.fn, next.x + next.w)
    else p.canvas.focus({ preventScroll: true })
  }
  function boot() {
    const canvas = p.canvas
    const stroke = pettingGesture()
    window.addEventListener('storage', (e) => {
      if (e.storageArea === storage) garden.sync(e.key)
    })
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) garden.sync(null)
    })
    function pet(actor) {
      voiceAt = performance.now() + 45000
      call(actor.pet)
    }
    function hold(press) {
      if (press !== pressing || press.moved || press.petted || !state.sound || document.hidden) return
      if (state.page || state.settings || !state.drag) return
      press.petted = true
      pet(press.hit.actor)
    }
    canvas.tabIndex = 0
    canvas.setAttribute('role', 'application')
    canvas.setAttribute('aria-label', 'Zoo')
    canvas.style.webkitTouchCallout = 'none'
    canvas.addEventListener('contextmenu', (e) => {
      if (pressing?.touch) e.preventDefault()
    })
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || pressing) return
      stroke(null)
      e.preventDefault()
      state.mx = e.clientX
      state.my = e.clientY
      state.focus = null
      const hit = ui.find(state.mx, state.my)
      if (!hit?.input) textEntry.end()
      canvas.setPointerCapture(e.pointerId)
      pressing = { pointerId: e.pointerId, x: state.mx, y: state.my, hit, scroll: state.scroll }
      if (hit?.actor) {
        const actor = hit.actor
        state.drag = { actor, dx: actor.x - state.mx, dy: actor.y - state.my }
        if (state.sound && (e.pointerType === 'touch' || e.pointerType === 'pen')) {
          pressing.touch = true
          // Some screens report full pressure even for a tap. Only a rise in
          // pressure should shortcut the hold timer.
          pressing.pressure = e.pressure
          setTimeout(hold, 500, pressing)
        }
      }
    })
    canvas.addEventListener('pointermove', (e) => {
      if (pressing && e.pointerId !== pressing.pointerId) return
      if (!state.page) state.focus = null
      state.mx = e.clientX
      state.my = e.clientY
      if (pressing) {
        const dy = e.clientY - pressing.y
        if (Math.hypot(e.clientX - pressing.x, dy) > 6) pressing.moved = true
        if (state.drag) {
          state.drag.moved = pressing.moved
          if (pressing.touch) {
            pressing.pressure = Math.min(pressing.pressure, e.pressure)
            if (e.pressure >= 0.75 && e.pressure - pressing.pressure >= 0.15) hold(pressing)
          }
        } else if (pressing.moved && state.page) state.scroll = clamp(pressing.scroll - dy, 0, state.limit)
      } else {
        const o = ui.find(e.clientX, e.clientY)?.actor
        if (o && Math.hypot(e.movementX, e.movementY) > 2) o.joy = Math.min(0.86, o.joy + 0.073)
        if (
          o &&
          state.sound &&
          !e.buttons &&
          e.pointerType !== 'touch' &&
          stroke(o.pet.id, e.clientX, e.clientY, o.size, performance.now())
        )
          pet(o)
      }
    })
    canvas.addEventListener('pointerup', (e) => {
      if (pressing && e.pointerId !== pressing.pointerId) return
      const start = pressing
      const drag = state.drag
      pressing = null
      state.drag = null
      if (e.pointerType === 'touch') state.mx = state.my = null
      if (!start || (start.petted && !start.moved)) return
      const how = start.hit?.actor
      if (!start.moved && start.hit) {
        if (how) {
          how.joy = 1
          call(how.pet)
        }
        use(start.hit.fn, e.clientX, e.clientY)
        return
      }
      if (!state.page && drag?.moved && !garden.place(drag.actor, e.clientX + drag.dx, e.clientY + drag.dy)) {
        notify(
          L('Couldn’t save this position. It will last until reload.', '无法保存位置，刷新前会保留本次移动。'),
        )
      }
    })
    function releasePointer() {
      stroke(null)
      state.drag = pressing = null
      state.mx = state.my = null
      if (!state.page) state.focus = null
    }
    canvas.addEventListener('pointercancel', (e) => {
      if (e.pointerId === pressing?.pointerId) releasePointer()
    })
    window.addEventListener('blur', releasePointer)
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
    window.addEventListener('paste', (e) => {
      const d = state.data
      if (state.page !== 'design' || !d.starter || !d.started || !e.clipboardData) return
      e.preventDefault()
      use(() => updateStarter(d, readReply(e.clipboardData.getData('text/plain'))))
    })
    canvas.addEventListener('dragover', (e) => e.preventDefault())
    canvas.addEventListener('drop', (e) => {
      e.preventDefault()
      const f = e.dataTransfer.files[0]
      if (f) use(importFile, f)
    })
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || textEntry.read()) return
      if (!state.page && menu.keydown(e)) return
      const list = ui.regions
      const selected = list.findIndex((item) => item.key === state.focus)
      if (e.key === 'Escape') {
        back()
      } else if (e.key === 'Tab') {
        e.preventDefault()
        moveFocus(state.focus, e.shiftKey)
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
    menu = settings(p, ui, state, drawerPage, window.AudioContext ? sound : undefined)
    drawHome = landing?.(p, ui, state, menu)
    garden = field(p, storage)
    drawPanel = panels({
      startEditing,
      updateStarter,
      p,
      state,
      local,
      ui,
      net,
      textEntry,
      open,
      back: () => back(true),
      moveFocus,
      select,
      notify,
      L,
    })
    document.documentElement.lang = state.language
    boot()
    document.getElementById('start-guide')?.remove()
    start()
  }
  p.draw = render
  p.windowResized = () => p.resizeCanvas(innerWidth, innerHeight)
  canUpdate = () =>
    !sessionOnly &&
    !state.loading &&
    !state.page &&
    !state.settings &&
    !state.drag &&
    !pressing &&
    !textEntry.read() &&
    !importing
}
let canUpdate = () => false
startFrontend('viewer', () => {
  new window.p5(sketch, document.querySelector('main'))
  return () => canUpdate()
})
