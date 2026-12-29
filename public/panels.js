import { abilityPanel, savePanel } from './agent-panel.js'
import { socialPages } from './social.js'
import { gazeFor, portrait, species } from './animals.js'
import { sameAppearance } from './starter.js'
import { clamp } from './field.js'
import { readReply, starterPrompt } from './design.js'

export function panels({
  greetCapybara,
  startEditing,
  updateStarter,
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
  L,
}) {
  const c = p.drawingContext
  const { box, width, label, glyph, rule } = ui
  const close = () => open()
  const clipboard = async (value, message = L('Copied', '已复制')) => {
    try {
      await navigator.clipboard.writeText(value)
      notify(message)
    } catch {
      throw Error(L('Clipboard blocked. Allow clipboard access and try again.', '浏览器未允许写入剪贴板。'))
    }
  }
  const ask = (message, fn) => open('confirm', { message, fn })
  const ability = async (pet, onboarding = false, run = false) => {
    const reader = s.me.pet.id
    const view = s.data
    const owner = pet.id === reader
    const definition = await net.api('ability' + (owner ? '' : '?target=' + encodeURIComponent(pet.id)))
    if (reader !== s.me?.pet.id || view !== s.data) return
    const current = s.library.animals.find((a) => a.id === pet.id)
    if (!current || current.revision !== definition.revision) return
    const options = local.options(current)
    const data = {
      pet: current,
      definition,
      revision: definition.revision,
      onboarding,
      trigger: definition.trigger === 'return' ? 'return' : (options.trigger ?? definition.trigger),
      allowHost: definition.trigger !== 'return' && !!options.allowHost,
      memory: options.memory || '',
      schedule: options.schedule || '',
    }
    open('ability', data)
    if (run) await runAbility(data)
  }
  async function runAbility(data) {
    if (s.data !== data || data.busy) return
    data.busy = true
    try {
      const result = await local.runOnce(data.pet, data.definition, { allowHost: data.allowHost })
      if (s.data !== data) return
      if (result && data.definition.trigger === 'return') {
        close()
        greetCapybara(true)
        return
      }
      data.result = result
      s.scroll = 0
    } finally {
      data.busy = false
    }
  }
  const set = async (path, payload = {}) => {
    const r = await net.api(path, payload)
    await net.refresh()
    return r
  }
  return function draw({ pane, slim, left }) {
    const { theme, data: d, page, mx, my } = s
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
      const { key = title, primary = false, color = ink, icon = 'right', detail = '', subtitle = '' } = options
      const height = subtitle ? 68 : 50,
        v = y + height / 2
      const hot = hit('btn' + key, subtitle ? title + '. ' + subtitle : title, x, y, l, height, fn)
      const fg = primary ? paper : hot ? spot : color
      if (primary) box(x, y, l, height, hot ? spot : ink)
      else rule(x, y + height, r, y + height, line, 0.8)
      label(title, x + (primary ? 15 : 0), subtitle ? v - 10 : v, 15, {
        weight: primary ? 550 : 500,
        color: fg,
        max: l - (detail ? width(detail, 12, 500, true) + 46 : 46),
      })
      if (subtitle) {
        const size = Math.min(13, (13 * (l - 58)) / width(subtitle, 13, 450))
        label(subtitle, x + 15, v + 11, size, { color: fg, weight: 450 })
      }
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
    function input(
      key,
      title,
      value,
      change,
      { max = 68, type = 'text', placeholder = '', privateText = false, readOnly = false } = {},
    ) {
      const row = y,
        baseline = row + 42
      const edit = textEntry.read()
      const focus = edit?.id === key
      const start = focus ? edit.start : value.length
      // Never paint, measure or scan a potentially large private save on
      // each frame. The native selection still contains the complete JSON.
      const caret = privateText ? 0 : width(value.slice(0, start), 16)
      const offset = focus ? Math.min(0, l - 7 - caret) : 0
      function begin(tx) {
        const selection = textEntry.read()
        if (selection?.id !== key) {
          textEntry.begin({
            id: key,
            label: title,
            value,
            max,
            type,
            readOnly,
            x,
            y: baseline,
            onChange: (val) => {
              s.error = ''
              change(val)
            },
            onEnter: () => textEntry.end(),
            onEscape: () => textEntry.end(),
            onTab: (reverse) => moveFocus(key, reverse, true),
          })
          if (privateText) textEntry.selectAll()
        } else if (privateText) textEntry.selectAll()
        else {
          let ix = 0
          while (ix < value.length && width(value.slice(0, ix + 1), 16) < tx - x - offset + 3) ix++
          textEntry.caret(ix)
        }
      }
      hit(key, title, x, row, l, 62, begin, { input: true })
      label(title, x, row + 10, 12, { mono: true, color: focus ? spot : muted })
      if (privateText) {
        const summary = value ? L('Private save', '个人存档') + ' · ' + value.length : placeholder
        if (focus && start !== edit.end) box(x, baseline - 12, width(summary, 16), 24, '#a7a3fa')
        label(summary, x, baseline, 16, { color: value ? ink : muted, max: l })
        rule(x, row + 62, r, row + 62, focus ? spot : ink, focus ? 1.7 : 0.84)
        y += 79
        return
      }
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
      const personal = page === 'menu'
      // Keep a gap between the two guest actions. Give longer translations
      // their own rows instead of clipping a question or shrinking the type.
      const pair = actions.length === 2
      const fits = (font) => actions.reduce((sum, a) => sum + width(a.title, font, 550) + 26, 24) <= l
      let font = l < 310 ? 15 : 17
      while (pair && font > 15 && !fits(font)) font--
      const stacked = actions.length > 2 || (pair && !fits(font))
      if (stacked) font = 17
      const row = personal
        ? clamp(h * 0.14, 44, 66)
        : stacked
          ? clamp(h * 0.066, 46, 58)
          : clamp(h * 0.11, 60, 92)
      const bar = personal || stacked ? actions.length * row : row
      // Allow short embedded views to scroll instead of squeezing the portrait.
      const available = h - bar - top
      const room = personal ? Math.max(140, available) : available
      const offset = personal ? s.scroll : 0
      const nameSize = Math.min(clamp(room * 0.1, 24, 44), Math.max(19, (l * 36) / width(a.name, 36, 600)))
      const space = clamp(room * 0.06, 9, 40)
      const size = Math.max(40, Math.min(l * 0.7, (room - nameSize - 40) * 0.69, 302))
      const start = top - offset + (room - size - space - nameSize - 40) * 0.45
      const cy = start + size / 2
      // Leave space for the taller ears and orbiting dots on template animals.
      const extended = personal && !a.sketch && !['cat', 'capybara'].includes(a.species)
      drawPreview(a, center, cy, extended ? size * 0.82 : size)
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

      const barY = top + room - offset
      rule(x, barY, r, barY, ink)
      if (personal) {
        actions.forEach(({ title, run }, index) => {
          const y = barY + index * row
          const active = hit('action-' + index, title, left, y, pane, row, run)
          ui.drawerRow(title, x, r, y, row, active)
        })
        if (room > available) y = barY + bar
        return
      }
      if (stacked) for (let i = 1; i < actions.length; i++) rule(x, barY + row * i, r, barY + row * i, line, 0.8)
      actions.forEach(({ title, icon, run }, index) => {
        const y = barY + (stacked ? index * row : 0)
        const middle = y + Math.min(row / 2, 37)
        const length = stacked || !pair ? l : width(title, font, 550) + 26
        const left = index ? r - length : x
        const hot = hit('action-' + index, title, left - 8, y, length + 16, row, run)
        const color = hot ? spot : ink
        glyph(icon, icon === 'right' ? left + length - 9 : left + 9, middle, 18, color)
        label(title, icon === 'right' ? left : left + 26, middle, font, { color, weight: 550 })
      })
    }
    let title = ''
    if (page === 'starters') {
      title = L('Choose a starter', '选择初始动物')
      const { original, choices } = d
      const columns = l >= 396 && h < 560 ? 4 : 3
      const rows = Math.ceil(choices.length / columns)
      const cell = l / columns
      const row = clamp((h - top - 48) / rows, 100, 186)
      const diameter = Math.min(cell * 0.56, (row - 34) * 0.65)
      choices.forEach((draft, i) => {
        const col = i % columns
        const left = x + col * cell
        const center = left + cell / 2
        const [zh, , en] = species[draft.species]
        const name = L(en, zh)
        const hot = hit('starter-' + draft.species, name, left, y, cell, row, () =>
          open('design', { original, draft, starter: true }),
        )
        if (y < h && y + row > top) {
          if (hot) box(left, y + 1, cell, row - 2, wash)
          drawPreview(draft, center, y + (row - 28) / 2, diameter)
          label(name, center, y + row - 19, cell < 104 ? 13 : 15, {
            align: 'center',
            color: hot ? muted : ink,
            max: cell - 6,
          })
          if (sameAppearance(original, draft)) glyph('check', center + diameter * 0.61, y + 13, 14, ink)
        }
        if (col === columns - 1 || i === choices.length - 1) {
          gap(row)
          if (i < choices.length - 1) rule(x, y, r, y, line, 0.8)
        }
      })
    }
    function starterActions(draft, save) {
      const copy = L('Copy to edit this look', '复制提示词，修改造型')
      async function begin() {
        if (d.busy || s.data !== d) return
        d.busy = true
        try {
          const session = net.localFiles ? crypto.randomUUID() : null
          const text = starterPrompt(draft, session)
          try {
            await clipboard(text, L('Paste into your AI chat', '粘贴到 AI 对话中'))
          } catch {
            if (window.prompt(copy, text) === null) return
          }
          if (s.data !== d) return
          startEditing(d, session)
          s.focus = null
          s.error = ''
        } finally {
          d.busy = false
        }
      }
      async function paste() {
        let value
        try {
          value = await navigator.clipboard.readText()
        } catch {
          d.manual = true
          return
        }
        if (s.data === d) updateStarter(d, readReply(value))
      }
      if (!d.started) {
        button(copy, begin, {
          primary: true,
          icon: 'copy',
          subtitle: L('Paste into your current AI chat to continue.', '粘贴到当前 AI 对话中继续设计。'),
        })
      } else {
        if (d.manual) {
          input(
            'reply',
            L('Paste reply', '粘贴回复'),
            '',
            (v) => {
              try {
                updateStarter(d, readReply(v))
              } catch (e) {
                s.error = e.message
              }
            },
            { max: 26001 },
          )
        } else {
          button(L('Paste reply', '粘贴回复'), paste, { primary: !d.updated && !net.localFiles })
        }
      }
      if (d.started || s.error) {
        gap(7)
        const hint = net.localFiles
          ? L(
              'Codex, Cursor or Claude Code can update this preview from your Zoo folder. In other chats, paste the reply here.',
              '在 Zoo 文件夹中用 Codex、Cursor 或 Claude Code 修改，预览会自动更新。其他对话请把回复粘贴回来。',
            )
          : L('Paste each reply here to see your changes.', '每次把回复粘贴回来，就能看到改动。')
        block(s.error || hint, { size: 13, color: s.error ? spot : muted })
      }
      if (d.original.sketch) block(L('This will replace your custom drawing.', '采用后会替换你自绘的形象。'))
      if (s.sessionOnly) block(L('Changes last only in this view.', '更改仅在当前画布打开时保留。'))
      button(d.updated ? L('Save', '保存') : L('Use as is', '直接使用'), save, {
        primary: Boolean(d.updated),
      })
    }
    // A proposal is read-only here. Saving applies exactly the preview
    // and never overwrites an intervening edit from another tab or local AI.
    if (page === 'design') {
      title = L('My character', '我的动物')
      const { draft, original } = d
      const renamed = draft.name !== original.name
      const save = async () => {
        if (d.busy || d !== s.data || draft !== d.draft) return
        if (['name', 'species', 'color', 'sketch'].some((key) => original[key] !== s.me.pet[key]))
          throw Error(L('Animal changed. Reload before saving.', '形象已更新，请刷新后再试'))
        d.busy = true
        try {
          await set('pet', { ...draft, sketch: draft.sketch ?? null })
          if (s.data !== d) return
          if (!d.starter || s.trail.length <= 1) close()
          else {
            // Return past the picker to My character, ready to edit in chat.
            back()
            back()
            s.focus = null
          }
          if (renamed && !d.starter)
            notify(
              s.sessionOnly
                ? L('Name changed for this visit only.', '新名字仅在本次打开时有效。')
                : L('Saved as ' + draft.name, '已保存新名字：' + draft.name),
              1600,
            )
        } finally {
          d.busy = false
        }
      }
      const reserved = d.starter ? 265 + (original.sketch ? 40 : 0) + (s.sessionOnly ? 40 : 0) : 180
      const room = clamp(h - top - reserved, 100, Math.min(410, l * 1.08))
      preview([draft], room)
      label(draft.name, x + l / 2, y + 7, 23, { weight: 600, align: 'center', max: l })
      gap(40)
      if (d.starter) starterActions(draft, save)
      else {
        button(L('Save', '保存'), save, { primary: true })
        gap(8)
        let hint = L(
          'This draft survives a refresh. Save to keep it or close to discard.',
          '刷新会保留草稿。点「保存」应用修改，关闭则放弃。',
        )
        if (renamed) {
          hint = sameAppearance({ ...original, name: draft.name }, draft)
            ? L(
                'Save to rename ' + original.name + ' to ' + draft.name + '.',
                '点「保存」将 ' + original.name + ' 改名为 ' + draft.name + '。',
              )
            : L(
                'Save to keep ' + draft.name + ' in your Zoo.',
                '点「保存」让 ' + draft.name + ' 留在你的动物园。',
              )
        }
        if (s.sessionOnly) hint = L('Changes last only in this view.', '更改仅在当前画布打开时保留。')
        if (!sameAppearance(original, s.me.pet))
          hint = L('Animal changed. Reload before saving.', '形象已更新，请刷新后再试')
        block(s.error || hint, { size: 13, color: s.error ? spot : muted })
      }
    }
    if (
      [
        'menu',
        'other',
        'library',
        'journal',
        'edit',
        'publish',
        'post',
        'excerpt',
        'link',
        'connect',
        'review',
        'share',
        'invite',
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
        animalDetail,
        drawPreview,
        notify,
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
    if (page === 'ability' || page === 'agentOptions' || page === 'agentEdit') {
      title = abilityPanel({
        s,
        local,
        block,
        caption,
        gap,
        button,
        group,
        input,
        drawPreview,
        open,
        back,
        close,
        set,
        clipboard,
        notify,
        L,
        theme,
        x,
        l,
        ui,
        getY: () => y,
        runAbility,
      })
    }
    if (page === 'portable') {
      title = savePanel({ s, net, block, gap, button, ask, close, clipboard, notify, input, L, theme })
    }
    if (page === 'confirm') {
      title = L('Restore Zoo?', '恢复动物园？')
      block(d.message, { color: ink, size: 17 })
      button(L('Restore Zoo', '恢复动物园'), d.fn, { primary: true })
      button(L('Cancel', '取消'), back)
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
      const titleSize = Math.min(slim ? 26 : 30, Math.max(15, (26 * (titleWidth - 2)) / width(title, 26, 550)))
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
    if (s.error && page !== 'design') {
      box(x, h - 66, l, 46, ink)
      label(s.error, x + 13, h - 43, 14, { color: paper, max: l - 30 })
    }
  }
}
