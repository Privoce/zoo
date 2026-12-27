import { socialPages } from './social.js'
import { gazeFor, species, portrait } from './animals.js'
import { isCreatorName } from './author.js'
import { readAnimals } from './client.js'
import { clamp } from './field.js'
import { chatPrompt } from './design.js'

export function panels({
  p,
  state: s,
  local,
  ui,
  net,
  textEntry,
  open,
  back,
  moveFocus,
  select,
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
  const titleFor = (pet) =>
    pet.sketch ? L('p5 sketch', 'p5 作品') : species[pet.species][s.language === 'en' ? 2 : 0]
  return function draw({ pane, slim, left }) {
    const { theme, me, data: d, page, mx, my } = s
    const { ink, paper, muted, spot, wash, line } = theme
    const w = p.width,
      h = p.height
    const space = slim ? 21 : 31
    const x = left + space,
      r = w - space,
      l = r - x
    const detail = page === 'other' || page === 'menu'
    const top = detail ? clamp(h * 0.14, 44, slim ? 68 : 78) : slim ? 78 : 92,
      headerY = top / 2
    let tools = []
    let byline = ''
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
      return ui.hit(key, name, tx, ty, tw, th, fn, { ...extras, panelTop: top })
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
            onTab: (reverse) => moveFocus(key, reverse, true),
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
    function drawPreview(animal, cx, cy, diameter) {
      const gaze = gazeFor(animal, mx == null ? null : mx - cx, my == null ? null : my - cy, diameter, s.t)
      portrait(p, animal, cx, cy, diameter, s.t, gaze)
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
        drawPreview(a, dx, dy, Math.min(dh * 0.68, (l * 0.59) / animals.length))
      }
      c.restore()
      y += dh + 20
    }
    function animalDetail(a, actions, more, authorLink) {
      tools = more
      const center = x + l / 2
      const bar = clamp(h * 0.11, 60, 92)
      const room = h - bar - top
      const nameSize = Math.min(clamp(room * 0.1, 24, 44), Math.max(19, (l * 36) / width(a.name, 36, 600)))
      const space = clamp(room * 0.06, 9, 40)
      const size = Math.max(40, Math.min(l * 0.7, (room - nameSize - 40) * 0.69, 302))
      const start = top + (room - size - space - nameSize - 40) * 0.45
      const cy = start + size / 2
      drawPreview(a, center, cy, size)
      label(a.name, center, start + size + space + nameSize / 2, nameSize, {
        align: 'center',
        weight: 600,
        max: l,
      })

      const byY = start + size + space + nameSize + 22
      const author = a.author?.name
      if (author && author !== 'Uncredited') {
        const by = L('by', '作者')
        byline = by + ' ' + author
        const font = clamp((16 * (l - 25)) / width(byline, 16), 13, 16)
        const prefix = width(by, font) + 5
        const length = Math.min(l, prefix + width(author, font) + 20)
        const begin = center - length / 2
        const hot = hit('author', byline, begin - 8, byY - 22, length + 16, 44, authorLink)
        const color = hot ? spot : muted
        label(by, begin, byY, font, { color })
        label(author, begin + prefix, byY, font, { color, max: length - prefix - 20 })
        glyph('out', begin + length - 7, byY, 14, color)
      } else {
        byline = page === 'menu' && !a.sketch ? L('by you', '作者  你') : L('Author unknown', '作者未知')
        label(byline, center, byY, 16, { align: 'center', color: muted })
      }

      const barY = h - bar
      const middle = barY + Math.min(bar / 2, 37)
      rule(x, barY, r, barY, ink)
      actions.forEach(({ title, icon, run }, index) => {
        const font = l < 310 ? 15 : 17
        const length = width(title, font, 550) + 26
        const left = index ? r - length : x
        const hot = hit('action-' + index, title, left - 8, barY, length + 16, bar, run)
        const color = hot ? spot : ink
        glyph(icon, icon === 'right' ? left + length - 9 : left + 9, middle, 18, color)
        label(title, icon === 'right' ? left : left + 26, middle, font, { color, weight: 550 })
      })
    }
    let title = ''
    if (page === 'appearance' && me.hasAnimal) {
      title = L('Appearance', '形象')
      const palette = d.source || d.original
      const colorFor = (key) => (key === palette.species ? palette.color : species[key][1])
      const draft = {
        name: d.name.trim() || ' ',
        species: d.species,
        color: colorFor(d.species),
        sketch: d.sketch,
      }
      const checkOriginal = () => {
        if (['name', 'species', 'color', 'sketch'].some((key) => d.original[key] !== s.me.pet[key]))
          throw Error(L('Animal changed. Reload before saving.', '形象已更新，请刷新后再试'))
      }
      // Files chosen here are only a preview. A visitor drop never enters this draft.
      const loadSketch = async (file) => {
        if (s.data !== d || d.busy) return
        d.busy = true
        try {
          const [source] = await readAnimals(file)
          if (s.data !== d) return
          checkOriginal()
          if (isCreatorName(source.name))
            throw Error(L('This name belongs to the creator.', '这是创作者保留的名字。'))
          Object.assign(d, { source, name: source.name, species: source.species, sketch: source.sketch })
          s.error = ''
          s.scroll = 0
        } finally {
          d.busy = false
        }
      }
      const save = async () => {
        if (d.busy) return
        checkOriginal()
        const name = d.name.trim()
        if (!name) throw Error(L('Enter a name.', '请填写名字。'))
        if (isCreatorName(name)) throw Error(L('This name belongs to the creator.', '这是创作者保留的名字。'))
        if (!/^[\p{L}\p{M}\p{N} _·-]{1,12}$/u.test(name))
          throw Error(L('Use letters, numbers, spaces or _ · -', '请用文字、数字、空格或 _ · -'))
        d.busy = true
        try {
          // Renaming alone must preserve custom colors supplied by the owner's AI.
          const patch = { name }
          if (d.species !== me.pet.species || d.sketch !== me.pet.sketch || draft.color !== me.pet.color)
            Object.assign(patch, { species: d.species, color: draft.color, sketch: d.sketch ?? null })
          await set('pet', patch)
          if (s.data === d) close()
        } finally {
          d.busy = false
        }
      }
      if (d.fromChat) {
        title = L('My character', '我的动物')
        const room = clamp(h - top - 180, 100, Math.min(410, l * 1.08))
        preview([draft], room)
        label(draft.name, x + l / 2, y + 7, 23, { weight: 600, align: 'center', max: l })
        gap(40)
        button(L('Save', '保存'), save, { primary: true })
        gap(8)
        block(
          s.error ||
            (s.widget?.sessionOnly
              ? L('Changes last only in this view.', '更改仅在当前画布打开时保留。')
              : L('Ask for changes in chat or save here.', '可以继续在对话里调整，也可以在这里保存。')),
          { size: 13, color: s.error ? spot : muted },
        )
      } else {
        const columns = h < 700 ? 6 : 4
        const cell = l / columns
        const row = cell * 0.83
        const keys = Object.keys(species)
        const grid = row * Math.ceil(keys.length / columns)
        preview([draft], clamp(h - top - grid - 269, 124, 264))
        label(s.error || titleFor(draft), r, y + 10, 12, {
          align: 'right',
          mono: !s.error,
          color: s.error ? spot : muted,
          max: l - 52,
        })
        input('name', L('Name', '名字'), d.name, (name) => (d.name = name), { max: 12, submit: save })
        keys.forEach((key, i) => {
          const px = x + (i % columns) * cell
          const py = y + Math.floor(i / columns) * row
          const animal = { name: draft.name, species: key, color: colorFor(key) }
          const hot = hit('animal-' + key, titleFor(animal), px, py, cell, row, () => {
            d.species = key
            d.sketch = undefined
            s.error = ''
          })
          const active = !draft.sketch && key === draft.species
          if (active || hot) {
            box(px, py, cell, row, wash)
            rule(px, py + row, px + cell, py + row, active ? ink : line, active ? 1.8 : 1)
          }
          portrait(p, animal, px + cell / 2, py + row / 2, row * 0.64, s.t, {}, 0, 0, 0)
        })
        y += grid + 20
        button(L('Save', '保存'), save, { primary: true })
        if (s.widget) {
          gap(10)
          block(
            L(
              'Try asking ChatGPT “Make me a mint fox named Pip.”',
              '试着告诉 ChatGPT「把我的动物变成薄荷绿的狐狸，叫小满。」',
            ),
          )
        } else {
          button(
            L('Copy for ChatGPT', '复制给 ChatGPT'),
            async () => {
              await clipboard(net.localFiles ? chatPrompt(location.origin, location.origin) : chatPrompt())
              notify(L('Paste into ChatGPT', '粘贴到 ChatGPT'))
            },
            { compact: true },
          )
          button(
            L('Use .js', '使用 .js'),
            () => {
              if (d.busy) return
              checkOriginal()
              chooseFile(loadSketch)
            },
            { compact: true },
          )
        }
      }
    }
    if (
      [
        'menu',
        'other',
        'library',
        'journal',
        'publish',
        'post',
        'excerpt',
        'ability',
        'connect',
        'submit',
        'review',
      ].includes(page)
    ) {
      title = socialPages({
        p,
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
        animalDetail,
        drawPreview,
        sound,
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
    const inset = s.trail.length || s.drawer ? 39 : 0
    if (inset) {
      const hot = ui.hit('back', L('Back', '返回'), x - 10, headerY - 22, 44, 44, back)
      glyph('left', x + 10, headerY, 20, hot ? spot : ink)
    }
    if (!detail) {
      const titleWidth = l - inset - 48
      const titleSize = Math.min(slim ? 26 : 30, Math.max(18, (26 * titleWidth) / width(title, 26, 550)))
      label(title, x + inset, headerY, titleSize, { weight: 550, max: titleWidth })
      rule(x, top - 1, r, top - 1, ink, 0.95)
    }
    s.panelTitle = byline ? title + ' · ' + byline : title
    if (tools.length) {
      const hot = ui.hit('more', L('More', '更多'), r - 86, headerY - 22, 44, 44, () => {
        d.more = true
        s.focus = null
      })
      label('•••', r - 64, headerY, 16, { align: 'center', color: hot || d.more ? spot : ink })
    }
    const closing = ui.hit('close', L('Close', '关闭'), r - 37, headerY - 21, 46, 42, close)
    glyph('cross', r - 12, headerY, 25, closing ? spot : ink)
    if (tools.length && d.more) {
      const dismiss = () => {
        d.more = false
        s.focus = null
      }
      s.panelTitle = L('More', '更多')
      // While open, a click outside the menu only dismisses it.
      ui.reset()
      ui.hit('outside', L('Dismiss', '收起'), 0, 0, w, h, dismiss)
      const menuWidth = Math.min(l, 219)
      const menuX = r - menuWidth
      const menuY = headerY + 22
      const row = Math.min(46, (h - menuY - 8) / tools.length)
      box(menuX, menuY, menuWidth, tools.length * row, ink)
      tools.forEach(({ title, icon, run }, i) => {
        const y = menuY + i * row
        const hot = ui.hit('tool-' + i, title, menuX, y, menuWidth, row, () => {
          dismiss()
          return run()
        })
        if (i) rule(menuX + 15, y, r - 15, y, muted, 0.7)
        label(title, menuX + 15, y + row / 2, 15, { color: paper, max: menuWidth - 56 })
        glyph(icon || 'right', r - 23, y + row / 2, 16, hot ? spot : paper)
      })
    }
    if (s.error && page !== 'appearance') {
      box(x, h - 66, l, 46, ink)
      label(s.error, x + 13, h - 43, 14, { color: paper, max: l - 30 })
    }
  }
}
