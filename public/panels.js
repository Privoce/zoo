import { socialPages } from './social.js'
import { species, portrait } from './animals.js'
import { clamp } from './field.js'

export function layout(w) {
  const slim = w < 680
  const pane = slim ? w : Math.min(w * 0.58, 476)
  return { pane, slim, left: w - pane }
}
export function panels({
  p,
  state: s,
  local,
  ui,
  net,
  textEntry,
  open,
  select,
  space: toggleSpace,
  notify,
  chooseFile,
  L,
  sound,
  use,
}) {
  const c = p.drawingContext
  const { box, width, label, glyph, rule } = ui
  const close = () => open()
  const clipboard = async (value) => {
    try {
      await navigator.clipboard.writeText(value)
      notify(L('Copied', '已复制'))
    } catch {
      throw Error(L('Clipboard blocked. Allow clipboard access and try again.', '浏览器未允许写入剪贴板。'))
    }
  }
  const ask = (message, fn) => open('confirm', { message, fn })
  const ability = async (pet) => {
    const reader = s.me.pet.id
    const view = s.data
    const owner = pet.id === reader
    const definition = await net.api('ability' + (owner ? '' : '?target=' + encodeURIComponent(pet.id)))
    if (reader !== s.me?.pet.id || view !== s.data) return
    open('ability', { pet, definition, revision: definition.revision })
  }
  const set = async (path, payload = {}) => {
    const r = await net.api(path, payload)
    await net.refresh()
    return r
  }
  const titleFor = (pet) => species[pet.species][s.language === 'en' ? 2 : 0]
  return function draw({ pane, slim, left }) {
    const { theme, me, data: d, page, mx, my } = s
    const { ink, paper, muted, spot, wash, line } = theme
    const w = p.width,
      h = p.height
    const space = slim ? 21 : 31
    const x = left + space,
      r = w - space,
      l = r - x
    const top = slim ? 78 : 92,
      headerY = top / 2
    let y = top + 20 - s.scroll
    if (!slim) {
      ui.hit('outside', L('Close', '关闭'), 0, 0, left, h, close)
    }
    box(left, 0, pane, h, paper)
    if (!slim) rule(left + 0.5, 0, left + 0.5, h, ink, 0.8)
    c.save()
    c.beginPath()
    c.rect(left, top, pane, h - top)
    c.clip()
    function hit(key, name, tx, ty, tw, th, fn, extras = {}) {
      if (ty + th <= top || ty > h) return false
      return ui.hit(key, name, tx, Math.max(top, ty), tw, Math.min(h, ty + th) - Math.max(top, ty), fn, extras)
    }
    function gap(n = 15) {
      y += n
    }
    function caption(title) {
      label(title, x, y + 8, 11, { mono: true, color: muted, max: l })
      y += 26
    }
    function block(message, options = {}) {
      const { size = 14, color = muted, mono = false, shade = false } = options
      const pad = shade ? 13 : 0
      const lines = []
      for (const part of String(message).split('\n')) {
        let line = ''
        for (const bit of part.split(/(\s+|[\u3000-\u9fff])/u)) {
          if (!bit) continue
          if (width(line + bit, size, 450, mono) > l - pad * 2) {
            if (line) lines.push(line.trim())
            line = ''
          }
          if (width(bit, size, 450, mono) > l - pad * 2) {
            for (const ch of bit) {
              if (width(line + ch, size, 450, mono) > l - pad * 2) {
                lines.push(line)
                line = ''
              }
              line += ch
            }
          } else line += bit
        }
        if (line) lines.push(line.trim())
      }
      const lineH = size * 1.49
      if (shade) box(x, y, l, lineH * lines.length + 2 * pad, wash)
      y += pad
      for (const str of lines) {
        label(str, x + pad, y + lineH / 2, size, { mono, color, weight: 450 })
        y += lineH
      }
      y += pad + 14
    }
    function button(title, fn, options = {}) {
      const { key = title, primary = false, color = ink, icon = 'right', detail = '', compact = false } = options
      const height = compact ? 42 : 50,
        v = y + height / 2
      const hot = hit('btn' + key, title, x, y, l, height, fn)
      const fg = primary ? paper : hot ? spot : color
      if (primary) box(x, y, l, height, hot ? spot : ink)
      else rule(x, y + height, r, y + height, line, 0.8)
      label(title, x + (primary ? 15 : 0), v, 15, {
        weight: primary ? 550 : 500,
        color: fg,
        max: l - (detail ? width(detail, 12, 500, true) + 46 : 46),
      })
      if (detail) label(detail, r - 29, v, 12, { align: 'right', mono: true, color: muted })
      glyph(icon, r - (primary ? 26 : 11), v, 17, fg)
      y += height + (primary ? 5 : 0)
    }
    function group(list, selected, fn, key = 'tab') {
      const part = l / list.length
      list.forEach(([code, name], i) => {
        const bx = x + i * part
        const hot = hit(key + code, name, bx, y, part, 42, () => fn(code))
        const active = code === selected
        label(name, bx + part * 0.5, y + 17, slim ? 13 : 14, {
          align: 'center',
          weight: active ? 600 : 450,
          color: hot ? spot : active ? ink : muted,
          max: part - 4,
        })
        rule(bx, y + 39, bx + part, y + 39, active ? ink : line, active ? 2 : 0.7)
      })
      y += 57
    }
    function input(key, title, value, change, { max = 68, type = 'text', placeholder = '', submit } = {}) {
      const row = y,
        baseline = row + 42
      const edit = textEntry.read()
      const focus = edit?.id === key
      const start = focus ? edit.start : value.length
      const caret = width(value.slice(0, start), 16)
      const offset = focus ? Math.min(0, l - 7 - caret) : 0
      function begin(tx) {
        const selection = textEntry.read()
        if (selection?.id !== key)
          textEntry.begin({
            id: key,
            label: title,
            value,
            max,
            type,
            x,
            y: baseline,
            onChange: (val) => {
              s.error = ''
              change(val)
            },
            onEnter: () => {
              textEntry.end()
              if (submit) use(submit)
            },
            onEscape: () => textEntry.end(),
          })
        else {
          let ix = 0
          while (ix < value.length && width(value.slice(0, ix + 1), 16) < tx - x - offset + 3) ix++
          textEntry.caret(ix)
        }
      }
      hit(key, title, x, row, l, 62, begin, { input: true })
      label(title, x, row + 10, 12, { mono: true, color: focus ? spot : muted })
      c.save()
      c.beginPath()
      c.rect(x, row + 20, l, 40)
      c.clip()
      if (focus && start !== edit.end)
        box(x + offset + caret, baseline - 12, width(value.slice(start, edit.end), 16), 24, '#a7a3fa')
      label(value || placeholder, x + offset, baseline, 16, { color: value ? ink : muted })
      if (focus && Math.floor(p.millis() / 440) % 2 === 0) box(x + offset + caret, baseline - 11, 1.3, 22, ink)
      c.restore()
      rule(x, row + 62, r, row + 62, focus ? spot : ink, focus ? 1.7 : 0.84)
      y += 79
    }
    function preview(animals, dh = 190) {
      const dy = y + dh * 0.51
      box(x, y, l, dh, wash)
      c.save()
      c.beginPath()
      c.rect(x, y, l, dh)
      c.clip()
      for (const [index, a] of animals.entries()) {
        const dx = x + (l * (index + 0.5)) / animals.length
        portrait(
          c,
          a,
          dx,
          dy,
          Math.min(dh * 0.68, (l * 0.59) / animals.length),
          s.t,
          mx == null ? 0 : (mx - dx) / 125,
          my == null ? 0 : (my - dy) / 125,
        )
      }
      c.restore()
      y += dh + 20
    }
    let title = ''
    if (page === 'menu' && me.hasAnimal) {
      title = me.pet.name
      button(L('Ability', '能力'), () => ability(me.pet))
      button(L('Library', '动物库'), () => open('library'))
      button('RSS', () => open('journal'))
      button(L('Share link', '分享链接'), () => open('publish'))
      button(s.code === 'plaza' ? L('Leave', '离开') : L('Talk', '近聊'), () => toggleSpace(s.code !== 'plaza'))
      button('MCP', () => open('connect'))
      button(L('Export .js', '导出 .js'), () => net.download(), { icon: 'save' })
    }
    if (page === 'create' && !me.hasAnimal) {
      title = L('New animal', '创建我的动物')
      input('name', L('Name', '名字'), d.name || '', (name) => (d.name = name), { max: 12 })
      const a = { name: d.name?.trim() || ' ', species: d.species }
      const cell = l / 6
      Object.keys(species).forEach((key, i) => {
        const px = x + (i % 6) * cell,
          py = y + Math.floor(i / 6) * (cell * 0.87)
        const anim = { ...a, species: key, color: species[key][1] }
        const hot = hit('animal-' + key, titleFor(anim), px, py, cell, cell * 0.87, () => {
          d.species = key
        })
        if (hot || key === a.species) {
          box(px, py, cell, cell * 0.87, wash)
          rule(px, py + cell * 0.87, px + cell, py + cell * 0.87, ink, 1.7)
        }
        portrait(c, anim, px + cell / 2, py + cell * 0.435, cell * 0.52, s.t, 0, 0, 0, 0, 0)
      })
      y += cell * 1.74 + 15
      button(
        L('Create', '创建'),
        async () => {
          if (d.busy) return
          const name = d.name?.trim()
          if (!name || !d.species) throw Error(L('Choose a name and species.', '请填写名字并选择物种。'))
          if (name.toLowerCase() === 'capi') throw Error(L('Capi belongs to Han Su.', 'Capi 属于 Han Su。'))
          d.busy = true
          try {
            await set('animal', { name, species: d.species, color: species[d.species][1] })
            close()
          } finally {
            d.busy = false
          }
        },
        { primary: true },
      )
    }
    if (
      [
        'other',
        'library',
        'journal',
        'publish',
        'post',
        'excerpt',
        'chat',
        'ability',
        'authorize',
        'connect',
        'submit',
        'review',
      ].includes(page)
    ) {
      title = socialPages({
        s,
        theme,
        c,
        x,
        l,
        r,
        h,
        top,
        slim,
        getY: () => y,
        ui,
        hit,
        button,
        group,
        block,
        caption,
        preview,
        input,
        gap,
        L,
        select,
        set,
        net,
        close,
        open,
        ask,
        clipboard,
        ability,
        local,
        chooseFile,
      })
    }
    if (page === 'confirm') {
      title = L('Confirm', '请确认')
      block(d.message, { color: ink, size: 17 })
      button(L('Confirm', '确认'), d.fn, { primary: true })
      button(L('Cancel', '取消'), close)
    }
    c.restore()
    s.limit = Math.max(0, y + s.scroll + 28 - h)
    s.scroll = clamp(s.scroll, 0, s.limit)
    if (s.limit) {
      const rail = h - top,
        thumb = (rail * rail) / (rail + s.limit)
      box(w - 6, top + ((rail - thumb) * s.scroll) / s.limit, 2, thumb, muted)
    }
    label(title, x, headerY, slim ? 26 : 30, { weight: 550, max: l - (page === 'menu' ? 105 : 48) })
    if (page === 'menu' && me.hasAnimal) {
      const hot = ui.hit('sound', L('Sound', '叫声'), r - 86, headerY - 21, 44, 42, sound)
      glyph(s.sound ? 'sound' : 'mute', r - 64, headerY, 23, hot || s.sound ? spot : ink)
    }
    rule(x, top - 1, r, top - 1, ink, 0.95)
    const closing = ui.hit('close', L('Close', '关闭'), r - 37, headerY - 21, 46, 42, close)
    glyph('cross', r - 12, headerY, 25, closing ? spot : ink)
    if (s.error) {
      box(x, h - 66, l, 46, ink)
      label(s.error, x + 13, h - 43, 14, { color: paper, max: l - 30 })
    }
  }
}
