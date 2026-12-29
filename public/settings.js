import { L, language, setLanguage } from './i18n.js'

// All settings pages use the same edge and width, including nested animal panels.
export function layout(w) {
  const slim = w < 680
  const pane = slim ? w : Math.min(w * 0.58, 476)
  return { pane, slim, left: w - pane }
}

export function settings(
  p,
  ui,
  state,
  visit = (key) => location.assign('/viewer.html?' + key),
  toggleSound,
  refresh,
) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const title = () => (state.settings === 'language' ? L('Language', '语言') : L('Settings', '设置'))
  const root = [
    { key: 'library', name: () => L('Adopt an animal', '领养动物') },
    { key: 'mine', name: () => L('My character', '我的动物') },
    { key: 'feed', name: () => L('Zoo Feed', '动物园动态') },
    { key: 'invite', name: () => L('Share Zoo', '分享 Zoo') },
  ]
  // The hosted creator page has no access to a user's private Zoo. Its
  // viewer link goes to the setup page, unlike a local folder's viewer.
  if (!state.publicProfile) root.push({ key: 'portable', name: () => L('Save Zoo', '保存动物园') })
  const dismiss = { key: 'close', name: () => L('Close', '关闭'), icon: () => 'cross' }
  const controls = [
    toggleSound && {
      key: 'sound',
      name: () => (state.sound ? L('Turn sound off', '关闭叫声') : L('Turn sound on', '开启叫声')),
      icon: () => (state.sound ? 'volume' : 'muted'),
    },
    { key: 'language', name: () => L('Language', '语言'), icon: () => 'globe' },
    dismiss,
  ].filter(Boolean)
  const headerButtons = () => (state.settings === 'language' ? [dismiss] : controls)
  const languages = [
    { key: 'en', name: () => 'English' },
    { key: 'zh', name: () => '中文' },
  ]
  const choices = () => (state.settings === 'language' ? languages : root)
  const credits = [
    { key: 'vocespace', name: () => 'VoceSpace', href: 'https://vocespace.com/' },
    { key: 'source', name: () => L('Open source', '开源'), href: 'https://github.com/Privoce/zoo' },
  ]
  const localNote = () =>
    L(
      ['Your Zoo code is run by your own AI', 'locally, not by us.'],
      ['你的 Zoo 代码由你自己的 AI 在本机运行，', '不由我们运行。'],
    )
  const noteText = (lines) => lines.join(L(' ', ''))
  function setPage(page) {
    state.settings = page
    state.focus = null
    if (page === 'root') p.canvas.setAttribute('aria-description', noteText(localNote()))
    else p.canvas.removeAttribute('aria-description')
  }
  let began = 0
  let start = 0
  function progress() {
    const end = state.settings ? 1 : 0
    if (still || start === end) return end
    const t = Math.min(1, (performance.now() - began) / (end ? 230 : 165))
    return end + (start - end) * (1 - t) ** 3
  }
  function slide(show) {
    start = progress()
    began = performance.now()
    setPage(show ? 'root' : '')
  }
  function close() {
    if (state.settings) slide(false)
    else state.focus = null
  }
  function restore() {
    // Returning from another drawer page does not replay the entrance.
    start = 1
    setPage('root')
  }
  function choose(key) {
    if (key === 'sound') return toggleSound()
    const link = credits.find((item) => item.key === key)
    if (link) {
      window.open(link.href, '_blank', 'noopener,noreferrer')
      return
    }
    if (key === 'close') return close()
    if (key === 'back') return restore()
    if (key === 'language') return setPage(key)
    if (state.settings === 'language') {
      state.focus = null
      setLanguage(key)
      state.language = language()
      refresh?.()
      return
    }
    start = 0
    setPage('')
    visit(key)
  }
  function keydown(e) {
    if (!state.settings) {
      if (state.focus !== 'settings' || !['Enter', ' ', 'ArrowDown'].includes(e.key)) return false
      slide(true)
      if (e.key === 'ArrowDown') state.focus = root[0].key
    } else {
      const keys = choices().map(({ key }) => key)
      if (state.settings === 'language') keys.push('back')
      else keys.push(...credits.map(({ key }) => key))
      keys.push(...headerButtons().map(({ key }) => key))
      const i = keys.indexOf(state.focus)
      if (e.key === 'Escape') {
        if (state.settings === 'language') restore()
        else {
          close()
          state.focus = 'settings'
        }
      } else if (['Tab', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        const back = e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)
        const next = back ? (i <= 0 ? keys.length - 1 : i - 1) : (i + 1) % keys.length
        state.focus = keys[next]
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (i >= 0) choose(keys[i])
      } else return false
    }
    e.preventDefault()
    return true
  }

  function credit(x, y, width, leading, lines) {
    const { muted, spot } = state.theme
    const before = L('Zoo by ', 'Zoo 由 ')
    const separator = L(' · ', ' ')
    const title = before + credits.map(({ name }) => name()).join(separator)
    const widest = Math.max(...[title, ...lines].map((line) => ui.width(line, 14, 400)))
    const size = Math.min(14, Math.floor((width * 14) / widest))
    const style = { color: muted, weight: 400 }
    const pad = ui.width(separator, size, 400) / 2
    let left = x + ui.label(before, x, y, size, style)
    credits.forEach(({ key, name }, i) => {
      if (i) left += ui.label(separator, left, y, size, style)
      const label = name()
      const w = ui.width(label, size, 400)
      const hot =
        state.settings && ui.hit(key, label, left - pad, y - 22, Math.max(44, w + 2 * pad), 44, () => choose(key))
      const color = hot ? spot : muted
      ui.label(label, left, y, size, { color, weight: 400 })
      ui.rule(left, y + 9, left + w, y + 9, color, 0.8)
      left += w
    })
    lines.forEach((line, i) => ui.label(line, x, y + leading * (i + 1), size, style))
  }
  function draw(right, cy) {
    const { ink, paper, spot } = state.theme
    const amount = progress()
    const size = p.width < 600 ? 15 : 17
    if (!state.settings) {
      const left = right - ui.width(title(), size, 550) - 23
      const hot = ui.hit('settings', title(), left - 10, cy - 22, right - left + 20, 44, () => slide(true))
      ui.label(title(), left, cy, size, { weight: 550, color: hot ? spot : ink })
      ui.glyph('right', right - 7, cy, 16, hot ? spot : ink)
      if (!amount) return
    }

    const { pane, slim } = layout(p.width)
    const left = p.width - pane * amount
    const inset = slim ? 21 : 31
    const x = left + inset
    const r = left + pane - inset
    const top = Math.max(0, -p.canvas.getBoundingClientRect().top)
    const height = Math.min(p.height, innerHeight)
    const header = Math.min(slim ? 78 : 92, height * 0.25)
    const items = choices()
    const nested = state.settings === 'language'
    const leading = height < 520 ? 18 : 20
    const note = localNote()
    const text = noteText(note)
    const lines = ui.width(text, 14, 400) <= r - x ? [text] : note
    const footer = nested ? 0 : leading * lines.length + 48
    const row = Math.min(66, (height - header - footer) / items.length)
    // Pointer regions move with the drawer. A dismissal cannot accidentally
    // activate an animal underneath it.
    if (state.settings) {
      ui.reset()
      ui.hit('outside', L('Dismiss', '收起'), 0, top, left, height, close)
    }
    ui.hit('outside', title(), left, top, pane, height, () => {})
    ui.box(left, top, pane, height, paper)
    if (!slim || amount < 1) ui.rule(left + 0.5, top, left + 0.5, top + height, ink, 0.8)
    const centerY = top + header / 2
    if (nested) {
      const back = ui.hit('back', L('Back', '返回'), x - 10, centerY - 22, 44, 44, restore)
      ui.glyph('left', x + 10, centerY, 20, back ? spot : ink)
    }
    const buttons = headerButtons()
    const firstX = r - 12 - (buttons.length - 1) * 44
    const titleX = x + (nested ? 39 : 0)
    ui.label(title(), titleX, centerY, slim ? 26 : 30, { weight: 550, max: firstX - 30 - titleX })
    buttons.forEach(({ key, name, icon }, i) => {
      const cx = firstX + i * 44
      const hot = state.settings && ui.hit(key, name(), cx - 22, centerY - 22, 44, 44, () => choose(key))
      ui.glyph(icon(), cx, centerY, key === 'close' ? 25 : 23, hot ? spot : ink)
    })
    ui.rule(x, top + header - 1, r, top + header - 1, ink)
    items.forEach((item, i) => {
      const y = top + header + i * row
      const active = state.settings && ui.hit(item.key, item.name(), left, y, pane, row, () => choose(item.key))
      const icon = nested ? (item.key === language() ? 'check' : null) : 'right'
      ui.drawerRow(item.name(), x, r, y, row, active, icon)
    })
    if (!nested) credit(x, top + height - footer + 24, r - x, leading, lines)
  }
  return {
    draw,
    progress,
    keydown,
    close,
    restore,
    get title() {
      return title()
    },
  }
}
