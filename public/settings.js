import { L, toggleLanguage } from './i18n.js'

// The public pages enter the viewer. In an open Zoo, use its current local
// character and library without reloading the canvas.
export function settings(p, ui, state, visit = (key) => location.assign('/viewer.html?' + key)) {
  const title = L('Settings', '设置')
  const choices = [
    { key: 'library', name: L('Library', '动物库'), run: () => visit('library') },
    { key: 'mine', name: L('My character', '我的动物'), run: () => visit('mine') },
  ]
  if (state.landing)
    choices.push({ key: 'chatgpt', name: L('ChatGPT setup', '连接 ChatGPT'), run: () => visit('chatgpt') })
  if (!state.widget)
    choices.push({ key: 'language', name: L('Switch to Chinese', '切换为英文'), run: toggleLanguage })

  function close() {
    state.settings = false
    state.focus = null
  }

  function choose(item) {
    close()
    item.run()
  }

  function keydown(e) {
    if (!state.settings) {
      if (state.focus !== 'settings' || !['Enter', ' ', 'ArrowDown'].includes(e.key)) return false
      state.settings = true
      state.focus = e.key === 'ArrowDown' ? choices[0].key : null
    } else {
      const i = choices.findIndex((item) => item.key === state.focus)
      if (e.key === 'Escape') {
        close()
        state.focus = 'settings'
      } else if (['Tab', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        const back = e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)
        const next = back ? (i <= 0 ? choices.length - 1 : i - 1) : (i + 1) % choices.length
        state.focus = choices[next].key
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (i >= 0) choose(choices[i])
      } else return false
    }
    e.preventDefault()
    return true
  }

  function draw(right, cy) {
    const { ink, paper, spot, muted } = state.theme
    const size = p.width < 600 ? 15 : 17
    const left = right - ui.width(title, size, 550) - 23
    if (state.settings) {
      // The first click elsewhere dismisses the menu without touching an animal.
      ui.reset()
      ui.hit('outside', L('Dismiss', '收起'), 0, 0, p.width, p.height, close)
    }
    const hot = ui.hit('settings', title, left - 10, cy - 22, right - left + 20, 44, () => {
      if (state.settings) close()
      else {
        state.settings = true
        state.focus = null
      }
    })
    const color = hot || state.settings ? spot : ink
    ui.label(title, left, cy, size, { weight: 550, color })
    ui.glyph(state.settings ? 'up' : 'down', right - 7, cy, 16, color)
    if (!state.settings) return
    const width = Math.min(218, right - 12)
    const x = right - width
    const top = cy + 24
    const height = Math.min(48, (p.height - top - 8) / choices.length)
    ui.box(x, top, width, choices.length * height, ink)
    choices.forEach((item, i) => {
      const y = top + i * height
      const baseline = y + height / 2
      const active = ui.hit(item.key, item.name, x, y, width, height, () => choose(item))
      if (i) ui.rule(x + 15, y, right - 15, y, muted, 0.7)
      if (item.key === 'language') {
        ui.label(L('Language', '语言'), x + 15, baseline, 15, { color: paper })
        ui.label(L('中文', 'English'), right - 15, baseline, 14, { align: 'right', color: active ? spot : paper })
      } else {
        ui.label(item.name, x + 15, baseline, 15, { color: paper })
        ui.glyph('right', right - 23, baseline, 16, active ? spot : paper)
      }
    })
  }
  return { draw, keydown, close, title }
}
