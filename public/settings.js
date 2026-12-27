import { L, language, setLanguage } from './i18n.js'

// All settings pages use the same edge and width, including nested animal panels.
export function layout(w) {
  const slim = w < 680
  const pane = slim ? w : Math.min(w * 0.58, 476)
  return { pane, slim, left: w - pane }
}

export function settings(p, ui, state, visit = (key) => location.assign('/viewer.html?' + key)) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const title = () => (state.settings === 'language' ? L('Language', '语言') : L('Settings', '设置'))
  const root = [
    { key: 'library', name: () => L('Library', '动物库') },
    { key: 'mine', name: () => L('My character', '我的动物') },
    { key: 'language', name: () => L('Language', '语言') },
  ]
  if (!state.widget) root.push({ key: 'chatgpt', name: () => L('ChatGPT setup', '连接 ChatGPT') })
  const languages = [
    { key: 'en', name: () => 'English' },
    { key: 'zh', name: () => '中文' },
  ]
  const choices = () => (state.settings === 'language' ? languages : root)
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
    state.settings = show ? 'root' : ''
    state.focus = null
  }
  function close() {
    if (state.settings) slide(false)
    else state.focus = null
  }
  function restore() {
    // Returning from another drawer page does not replay the entrance.
    start = 1
    state.settings = 'root'
    state.focus = null
  }
  function choose(key) {
    state.focus = null
    if (key === 'close') return close()
    if (key === 'back') return restore()
    if (key === 'language') {
      state.settings = key
      return
    }
    if (state.settings === 'language') {
      setLanguage(key)
      state.language = language()
      return
    }
    start = 0
    state.settings = ''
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
      keys.push('close')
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

  function draw(right, cy) {
    const { ink, paper, spot, line } = state.theme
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
    const row = Math.min(66, (height - header) / items.length)
    // Pointer regions move with the drawer. A dismissal cannot accidentally
    // activate an animal underneath it.
    if (state.settings) {
      ui.reset()
      ui.hit('outside', L('Dismiss', '收起'), 0, top, left, height, close)
    }
    ui.hit('outside', title(), left, top, pane, height, () => {})
    ui.box(left, top, pane, height, paper)
    if (!slim || amount < 1) ui.rule(left + 0.5, top, left + 0.5, top + height, ink, 0.8)
    const nested = state.settings === 'language'
    const centerY = top + header / 2
    if (nested) {
      const back = ui.hit('back', L('Back', '返回'), x - 10, centerY - 22, 44, 44, restore)
      ui.glyph('left', x + 10, centerY, 20, back ? spot : ink)
    }
    const closing = state.settings && ui.hit('close', L('Close', '关闭'), r - 37, centerY - 21, 46, 42, close)
    ui.label(title(), x + (nested ? 39 : 0), centerY, slim ? 26 : 30, { weight: 550 })
    ui.glyph('cross', r - 12, centerY, 25, closing ? spot : ink)
    ui.rule(x, top + header - 1, r, top + header - 1, ink)
    items.forEach((item, i) => {
      const y = top + header + i * row
      const center = y + row / 2
      const active = state.settings && ui.hit(item.key, item.name(), left, y, pane, row, () => choose(item.key))
      const color = active ? spot : ink
      ui.label(item.name(), x, center, 17, { color, weight: 520 })
      if (!nested) ui.glyph('right', r - 10, center, 20, color)
      else if (item.key === language()) ui.glyph('check', r - 10, center, 20, spot)
      ui.rule(x, y + row, r, y + row, line, 0.8)
    })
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
