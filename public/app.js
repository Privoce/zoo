import { companions, callAnimal } from './companion.js'
import { client } from './client.js'
import { press, paper, night } from './press.js'
import { typing } from './typing.js'
import { createClock } from './clock.js'
import { field, clamp } from './field.js'
import { panels, layout } from './panels.js'

new window.p5((p) => {
  const textEntry = typing()
  const state = {
    page: '',
    secrets: {},
    offset: 0,
    drag: null,
    hover: null,
    focus: null,
    clean: false,
    language: localStorage.zooLanguage || 'en',
    sound: false,
    scale: 1,
    lines: 1,
    theme: paper,
    speed: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1,
    scroll: 0,
    limit: 0,
    t: 0,
    dt: 0,
    mx: null,
    my: null,
    loading: true,
    fx: 0,
  }
  // Studio preferences only affect this browser's rendering, never the server clock.
  let frozen
  const limits = { scale: [0.7, 1.3], speed: [0, 2], offset: [-12, 12], lines: [0, 1.6] }
  try {
    const preferences = JSON.parse(localStorage.zooStudio || '{}')
    for (const [key, range] of Object.entries(limits)) {
      if (Number.isFinite(preferences[key])) state[key] = clamp(preferences[key], ...range)
    }
    frozen = preferences.frozen
    if (preferences.night) state.theme = night
  } catch {}
  const clock = createClock(frozen)
  function storeView() {
    const { speed, scale, lines, offset, theme } = state
    localStorage.zooStudio = JSON.stringify({
      speed,
      scale,
      lines,
      offset,
      night: theme === night,
      frozen: clock.snapshot(),
    })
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
  const net = client({ change, notify, invited: (code) => open('visit', { code }) })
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
      const prefix = line.generated ? L('Local AI', '本地 AI') : L('Local', '本地')
      notify(prefix + ' / ' + pet.name + '   ' + line.text)
      state.response = { pet: pet.id, ...line, at: Date.now() }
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
      notify(other.name + L(' would like to talk. Open Talk to reply.', ' 想和你聊天，点「近聊」回应。'))
    }
    garden.update(data.park, data.code)
    if (data.event) {
      garden.event(data.event)
      if (data.event.from !== data.me.pet.id) {
        tone(368)
        notify(data.event.message)
      }
      if (state.page === 'inbox') localStorage.zooRead = data.event.id
    }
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
  function tone(freq = 276) {
    if (!state.sound) return
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume()
    for (let i = 0; i < 3; i++) {
      const osc = audio.createOscillator(),
        g = audio.createGain(),
        a = audio.currentTime + i * 0.045
      osc.frequency.value = freq * [1, 1.499, 2.005][i]
      osc.connect(g)
      g.connect(audio.destination)
      g.gain.value = 0
      g.gain.linearRampToValueAtTime(0.035 / (1 + i), a + 0.013)
      g.gain.exponentialRampToValueAtTime(0.0001, a + 0.49)
      osc.start(a)
      osc.stop(a + 0.52)
    }
  }
  function notify(s) {
    toast = { s: String(s), until: performance.now() + 3300 }
  }
  function open(page = '', data = {}) {
    if (state.page === 'other' && location.hash.startsWith('#creator='))
      history.replaceState(null, '', location.pathname + location.search)
    if (state.page === 'studio') storeView()
    if (page) state.clean = false
    textEntry.end()
    state.page = page
    state.data = data
    state.scroll = state.limit = 0
    state.hover = state.focus = null
    state.error = ''
    toast = null
    if (page === 'journal') {
      localStorage.zooJournal = state.library.posts[0]?.id || 0
      use(() => net.refresh())
    }
    if (page === 'library' || page === 'talks') use(() => net.refresh())
    if (page === 'inbox') localStorage.zooRead = state.me.inbox[0]?.id || 0
    if (page !== 'manual') state.secrets = {}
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
  async function action(a) {
    if (state.busy) return
    state.busy = true
    try {
      const r = await net.send(a)
      open()
      tone(a.type === 'wave' ? 432 : 305)
      notify(r.message)
    } finally {
      state.busy = false
    }
  }
  async function enter(key) {
    await net.enter(key)
    open()
  }
  function select(animal) {
    if (animal.mine) open('edit', { pet: { ...state.me.pet } })
    else open('other', { pet: animal })
  }
  function save() {
    open()
    state.printing = true
  }
  function screen() {
    if (document.fullscreenElement) return document.exitFullscreen()
    if (document.documentElement.requestFullscreen) return document.documentElement.requestFullscreen()
    state.clean = true
  }
  async function importFile(file) {
    const result = await net.importFile(file)
    open()
    notify(result.message)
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
  function setTheme() {
    state.theme = state.theme === paper ? night : paper
  }
  function sound() {
    state.sound = !state.sound
    voiceAt = performance.now() + 45000
    if (state.sound) call(state.me.pet)
  }
  let voiceAt = 0,
    voiceIndex = 0
  function automaticCall() {
    if (document.hidden || !state.sound || !state.me || performance.now() < voiceAt) return
    const animals = state.park.animals.filter((a) => a.kind !== 'souvenir')
    voiceAt = performance.now() + 45000
    if (animals.length) call(animals[voiceIndex++ % animals.length])
  }
  function translate() {
    state.language = state.language === 'en' ? 'zh' : 'en'
    localStorage.zooLanguage = state.language
    document.documentElement.lang = state.language
  }
  function renderHeader(w, h) {
    const { label, logo, word, point, hit, glyph, width } = ui
    const { theme, code, me, park } = state
    const slim = w <= 720,
      flat = h < 510 && w > h && w >= 520,
      m = slim ? 18 : Math.round(w * 0.033)
    const y = flat ? 30 : slim ? 39 : Math.max(46, Math.round(h * 0.067))
    const hh = flat ? 28 : slim ? 32 : Math.min(60, w * 0.036)
    logo(m, y - hh / 2, hh, state.t)
    hit('about', 'Zoo', m, y - hh / 2 - 6, hh * 3.2, hh + 12, () => open('about'))
    const size = w < 360 || (flat && w < 650) ? 13 : slim ? 14 : w < 940 ? 15 : 16
    const unread = me.inbox.filter((e) => e.id > Number(localStorage.zooRead || 0) && e.from !== me.pet.id)
    const names = [L('Field', '广场'), L('My space', '我的园区'), L('Journal', '动态'), L('Inbox', '足迹')]
    const gap = w < 360 || (flat && w < 650) ? 15 : slim || w < 900 ? 22 : clamp(w * 0.03, 27, 52)
    const row = slim && !flat ? 83 : y
    const total = names.reduce((n, s) => n + width(s, size, 500), 0) + gap * (names.length - 1)
    let x = slim && !flat ? m + 13 : (w - total) * 0.5 - (w < 900 ? 44 : 0)
    for (let i = 0; i < names.length; i++) {
      const active = i === 0 ? code === 'plaza' : i === 1 && code !== 'plaza'
      const tw = word(
        names[i],
        x,
        row,
        [() => enter('plaza'), () => enter('me'), () => open('journal'), () => open('inbox')][i],
        {
          size,
          key: 'tab' + i,
          weight: active ? 600 : 500,
        },
      )
      if (active) point(x - 11, row - 1, 3.7, theme.spot)
      if (
        i === 2 &&
        state.library.posts.some((a) => a.id > Number(localStorage.zooJournal || 0) && a.author.id !== me.pet.id)
      )
        point(x + tw + 6, row - 7, 2.8, theme.spot)
      if (i === 3)
        label(String(unread.length).padStart(2, '0'), x + tw + 5, row - 6, 10, {
          mono: true,
          color: unread.length ? theme.spot : theme.muted,
        })
      x += tw + gap
    }
    const connect = L('Connect AI', '连接 AI')
    const cw = word(connect, w - m, y, () => open('connect', { tab: 'codex' }), {
      size: slim ? 14 : 15,
      arrow: true,
      align: 'right',
    })
    const gap2 = slim ? 22 : 32
    const soundX = w - m - cw - gap2 - 10
    if (!flat || w >= 590) {
      const over = hit('sound', L('Sound', '声音'), soundX - 18, y - 18, 36, 36, sound)
      glyph(state.sound ? 'sound' : 'mute', soundX, y, 22, over ? theme.spot : theme.ink)
    }
    if (!slim && !flat) word(L('中文', 'EN'), soundX - 33, y, translate, { size: 13, align: 'right' })
    if (!park.joined || !['me', 'plaza'].includes(code)) {
      const key = park.joined ? 'me' : code
      const item = park.joined ? L('Return home', '回家') : L('Join field', '进入广场')
      const lineY = row + (slim ? 34 : 42)
      word(item, w / 2, lineY, () => (park.joined ? enter(key) : action({ type: 'visit', code: key })), {
        align: 'center',
        size: 14,
        color: theme.spot,
        arrow: true,
      })
    }
  }
  function renderFoot(w, h) {
    const { theme, park, online } = state
    const { label, word, point, glyph, hit, width, rule } = ui
    const slim = w <= 720,
      flat = h < 510 && w > h && w >= 520,
      m = slim ? 18 : Math.round(w * 0.033)
    const bottom = flat ? 49 : slim ? 106 : clamp(h * 0.1, 72, 105)
    const y = h - bottom
    rule(m, Math.round(y) + 0.5, w - m, Math.round(y) + 0.5, theme.ink, 0.8)
    const row = flat ? y + 25 : slim ? y + 79 : y + bottom * 0.51
    const date = new Date()
    const clock = [date.getHours(), date.getMinutes(), date.getSeconds()]
      .map((n) => String(n).padStart(2, '0'))
      .join(':')
    const left = park.animals.length + ' ' + L('in field', '只在场')
    const count = word(left, m + (flat ? 7 : 13), row, () => open('list'), {
      size: flat ? 12 : 13,
      mono: true,
      key: 'residents',
    })
    point(m + (flat ? 0 : 3), row, 3.4, online ? theme.spot : theme.muted)
    if (w > 970 || (slim && !flat && w >= 365)) {
      label('/', m + count + 27, row, 12, { mono: true, color: theme.muted })
      label(clock, m + count + 46, row, 12, { mono: true, color: theme.muted })
    }
    const right = w - m
    const over = hit('fullscreen', L('Full screen', '全屏'), right - 29, row - 18, 36, 36, screen)
    glyph('expand', right - 9, row, 19, over ? theme.spot : theme.ink)
    const sw = word(L('Studio', '工作室'), right - 48, row, () => open('studio'), {
      align: 'right',
      size: slim ? 14 : 15,
    })
    glyph('studio', right - 64 - sw, row, 16, theme.ink)
    hit('studio-icon', 'Studio', right - 80 - sw, row - 14, 25, 30, () => open('studio'))
    const actions = [
      ['library', L('Library', '动物库'), () => open('library')],
      ['wave', L('Talk', '近聊'), () => open('talks')],
      ['share', L('Publish', '发布'), () => open('publish')],
      ['visit', L('Visit', '串门'), () => open('visit', {})],
      ['invite', L('Invite', '邀请'), () => open('invite')],
    ]
    const sz = slim ? 13 : w < 970 ? 14 : 15
    const compact = flat && w < 680
    const gap = clamp(w * 0.03, 20, 52)
    const full = actions.reduce((v, a) => v + width(a[1], sz, 500) + 25, 0) + gap * 4
    let x = (w - full) * 0.5 + (w >= 970 ? 20 : 0)
    actions.forEach(([icon, text, fn], i) => {
      if (compact) {
        const cell = (w - count - 2 * m - 155) / 5
        const left = m + count + 19 + i * cell
        const hot = hit('act' + i, text, left, row - 21, cell, 42, fn)
        label(text, left + cell / 2, row, sz, { align: 'center', color: hot ? theme.spot : theme.ink })
        return
      }
      const stacked = slim && !flat
      const tw = width(text, sz, 500)
      const px = stacked ? m + ((w - 2 * m) * (i + 0.5)) / 5 : x
      const py = stacked ? y + 23 : row
      const hot = hit(
        'act' + i,
        text,
        stacked ? px - 30 : px - 6,
        py - 18,
        stacked ? 60 : tw + 37,
        stacked ? 53 : 36,
        fn,
      )
      const col = hot || (icon === 'wave' && park.nearby.some((a) => a.theirs)) ? theme.spot : theme.ink
      glyph(icon, stacked ? px : px + 8, py, 18, col)
      label(text, stacked ? px : px + 25, stacked ? py + 21 : py, sz, {
        align: stacked ? 'center' : 'left',
        color: col,
      })
      x += tw + gap + 25
    })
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
      const extra = pet.mine
        ? L('YOU', '我')
        : pair?.theirs
          ? L('TALK', '近聊')
          : pet.kind === 'adopted'
            ? L('ADOPT', '领养')
            : pet.kind === 'souvenir'
              ? L('PRINT', '收藏')
              : ''
      const off = extra ? width(extra, 10, 500, true) + 14 : 0
      const ax = clamp(x - (tw + off) / 2, 8, p.width - tw - off - 10)
      if (extra) {
        ui.box(ax, y1 - 4.8, 6, 6, pet.mine ? theme.spot : theme.muted)
        label(extra, ax + 11, y1, 10, { mono: true, color: pet.mine ? theme.spot : theme.muted })
      }
      label(name, ax + off, y1, fs, { mono: true, color: col, max: maxW })
      const a = Math.min(x - r, ax - 3),
        b = Math.max(x + r, ax + tw + off + 3)
      hit(pet.id, name, a, y - r, b - a, y1 - y + r + 14, () => select(pet), { actor: o })
    }
  }
  function render() {
    const now = performance.now()
    state.dt = Math.min(0.08, (now - lastTime) / 1000)
    lastTime = now
    const { dt, theme } = state
    Object.assign(state, clock.sample(new Date(), dt, state.speed, state.offset))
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
      const panel = layout(w, h, state.page)
      let arr
      if (state.page === 'studio' && (panel.peek || panel.left)) {
        // Keep the entire field visible while changing controls, even in portrait mode.
        const width = panel.left || w,
          height = panel.peek || h
        const factor = Math.min(1, width / 960, height / 540)
        c.save()
        c.beginPath()
        c.rect(0, 0, width, height)
        c.clip()
        c.scale(factor, factor)
        garden.draw({ ...state, mx: null, my: null }, width / factor, height / factor)
        c.restore()
      } else arr = garden.draw(state)
      if (!state.clean && !state.printing) {
        if (!state.page) {
          labels(arr)
          renderHeader(w, h)
          renderFoot(w, h)
        } else drawPanel(panel)
      }
    }
    if (toast && now < toast.until && !state.printing && !state.clean) {
      const { s } = toast
      const tw = Math.min(w - 28, ui.width(s, 14) + 36)
      const y = state.page ? h - 48 : h - (w <= 720 ? 149 : 128)
      ui.box((w - tw) / 2, y - 18, tw, 36, theme.ink)
      ui.label(s, w / 2, y, 14, { align: 'center', color: theme.paper, max: tw - 20 })
    }
    ui.finish()
    c.restore()
    if (state.printing) {
      state.printing = false
      p.saveCanvas('zoo-' + Date.now(), 'png')
    }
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
        : 'crosshair'
  }
  function boot() {
    const canvas = p.canvas
    canvas.tabIndex = 0
    canvas.setAttribute('role', 'application')
    canvas.setAttribute('aria-label', 'Zoo. Tab to navigate, Enter to activate. F1 opens Studio.')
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
      if (hit?.slide) hit.slide(e.clientX)
    })
    canvas.addEventListener('pointermove', (e) => {
      state.mx = e.clientX
      state.my = e.clientY
      if (pressing) {
        const dy = e.clientY - pressing.y
        if (Math.hypot(e.clientX - pressing.x, dy) > 6) pressing.moved = true
        if (pressing.hit?.slide) pressing.hit.slide(e.clientX)
        else if (state.drag) state.drag.moved = pressing.moved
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
      if (state.clean) {
        state.clean = false
        return
      }
      if (start.hit?.slide) return
      const how = start.hit?.actor
      if (!start.moved && start.hit) {
        if (how) {
          how.joy = 1
          call(how.pet)
        }
        use(start.hit.fn, e.clientX, e.clientY)
        return
      }
      if (state.page || (start.moved && !how?.pet.mine) || !state.me) return
      if (!state.park.joined) {
        notify(L('Join the field to move.', '请先进入园区。'))
        return
      }
      const x = e.clientX,
        y = e.clientY
      garden.ripple(x, y, state.theme.ink)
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
    window.addEventListener('pagehide', () => {
      if (state.page === 'studio') storeView()
    })
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || textEntry.read()) return
      const list = ui.regions
      const selected = list.findIndex((item) => item.key === state.focus)
      if (e.key === 'Escape') {
        open()
        state.clean = false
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
      } else if (list[selected]?.step && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault()
        list[selected].step(e.key === 'ArrowLeft' ? -1 : 1)
      } else if (e.key === 'F1' && state.me) {
        e.preventDefault()
        open(state.page === 'studio' ? '' : 'studio')
      } else if (state.page) {
        if (['ArrowDown', 'ArrowUp'].includes(e.key))
          state.scroll = clamp(state.scroll + (e.key === 'ArrowDown' ? 64 : -64), 0, state.limit)
      } else if (e.key === ' ') {
        e.preventDefault()
        state.focus = null
        state.clean = !state.clean
      } else if (e.key.toLowerCase() === 's' && state.me) save()
      else if (e.key.toLowerCase() === 'm') sound()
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
      call,
      ui,
      net,
      textEntry,
      open,
      action,
      select,
      enter,
      notify,
      save,
      chooseFile,
      L,
      sound,
      setTheme,
      translate,
      use,
    })
    document.documentElement.lang = state.language
    boot()
    start()
  }
  p.draw = render
  p.windowResized = () => p.resizeCanvas(innerWidth, innerHeight)
}, document.querySelector('main'))
