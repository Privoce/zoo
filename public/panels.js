import { socialPages } from './social.js'
import { species, portrait } from './animals.js'
import { paper as dayTheme } from './press.js'
import { clamp } from './field.js'

const swatches = [
  '#ff5429',
  '#ef81b7',
  '#c597e9',
  '#484bf4',
  '#33a6b5',
  '#a6c944',
  '#e7af26',
  '#af7657',
  '#23242a',
]
export function layout(w, h, page) {
  const slim = w < 680
  const pane = slim ? w : Math.min(w * 0.58, 476)
  const peek = slim && page === 'studio' && h >= 570 ? Math.round(Math.min(w * 0.56, h * 0.27)) : 0
  return { pane, slim, peek, left: w - pane }
}
export function panels({
  p,
  state: s,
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
}) {
  const c = p.drawingContext
  const { box, point, width, label, glyph, rule } = ui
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
  const edit = () => select({ ...s.me.pet, mine: true })
  const set = async (path, payload = {}) => {
    const r = await net.api(path, payload)
    await net.refresh()
    return r
  }
  const manage = () => open('manage')
  const format = (n) => String(n).padStart(2, '0')
  const titleFor = (pet) => species[pet.species][s.language === 'en' ? 2 : 0]
  function status(a) {
    if (a.mine) return L('You', '我')
    if (a.kind === 'adopted') return L('Adopted', '领养')
    if (a.author) return L('Creator', '创作者')
    if (a.kind === 'demo' || a.sample) return L('Demo', '示例')
    if (a.kind === 'souvenir') return L('Edition', '纪念版')
    if (a.kind === 'resident') return L('Host', '园主')
    return Math.max(1, Math.ceil((a.until - Date.now()) / 3600000)) + L('h left', ' 小时后离开')
  }
  return function draw({ pane, slim, peek, left }) {
    const { theme, me, park, data: d, page, mx, my } = s
    const { ink, paper, muted, spot, wash, line } = theme
    const w = p.width,
      h = p.height
    const space = slim ? 21 : 31
    const x = left + space,
      r = w - space,
      m = (x + r) * 0.5,
      l = r - x
    const top = peek + (slim ? 78 : 92),
      headerY = (peek + top) / 2
    let y = top + 20 - s.scroll
    if (!slim) {
      if (page !== 'studio') {
        c.save()
        c.globalAlpha = 0.27
        box(0, 0, left, h, paper)
        c.restore()
      }
      ui.hit('outside', L('Close', '关闭'), 0, 0, left, h, close)
    }
    if (peek) ui.hit('outside', L('Close', '关闭'), 0, 0, w, peek, close)
    box(left, peek, pane, h - peek, paper)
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
    function slider(title, key, min, max, step, formatter) {
      const v = y + 40
      const value = s[key]
      label(title, x, y + 9, 15)
      label(formatter(value), r, y + 9, 12, { align: 'right', mono: true })
      rule(x, v, r, v, line, 1.2)
      const px = x + l * ((value - min) / (max - min))
      rule(x, v, px, v, ink, 1.4)
      point(px, v, 6.5, ink)
      const slide = (tx) => {
        s[key] = +(Math.round((min + clamp((tx - x) / l, 0, 1) * (max - min)) / step) * step).toFixed(2)
      }
      hit(key, title, x - 7, y + 21, l + 14, 38, () => {}, {
        slide,
        step: (n) => {
          s[key] = clamp(s[key] + n * step, min, max)
        },
      })
      y += 67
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
    if (page === 'list') {
      title = s.code === 'plaza' ? L('Field', '公共广场') : park.name
      const members = park.animals
      if (!members.length) block(L('No visitors here. Send an invitation.', '暂时没有来访，邀请朋友来玩。'))
      else caption(format(members.length) + L('   /   RESIDENTS', '   /   动物'))
      for (const a of members) {
        const v = y + 37
        const hot = hit(a.id, a.name, x, y, l, 74, () => select(a))
        portrait(c, a, x + 26, v, 39, s.t, 0, 0, 0, 0, 0)
        label(a.name, x + 67, v - 9, 16, { max: l - 105, color: hot ? spot : ink })
        label(titleFor(a) + '   /   ' + status(a), x + 67, v + 13, 12, { color: muted, max: l - 99 })
        glyph('right', r - 11, v, 16, hot ? spot : ink)
        y += 74
        rule(x, y, r, y, line, 0.7)
      }
      gap(20)
      if (park.mine) button(L('Import .js', '导入 .js'), chooseFile)
      button(L('Invite', '邀请'), () => open('invite'))
      gap()
      block(
        L('Visits last 24 hours. Demo animals respond locally.', '动物来访保留 24 小时。示例动物会自动回应。'),
      )
    }
    if (page === 'edit') {
      const a = d.pet
      title = L('Your animal', '我的动物')
      const persist = async () => {
        await set('pet', { name: a.name.trim(), species: a.species, color: a.color })
        close()
        notify(L('Saved', '已保存'))
      }
      const changed = () => ['name', 'species', 'color'].some((k) => a[k] !== me.pet[k])
      const download = async () => {
        if (changed()) throw Error(L('Save your changes before exporting.', '请先保存造型，再导出。'))
        await net.download()
      }
      group(
        [
          ['look', L('Look', '形象')],
          ['ability', L('Ability', '能力')],
          ['rss', L('My RSS', '我的 RSS')],
        ],
        'look',
        (v) => {
          if (v !== 'look' && changed()) throw Error(L('Save your changes first.', '请先保存当前形象。'))
          if (v === 'ability') return ability(me.pet)
          if (v === 'rss') open('myfeed')
        },
      )
      const value = me.pet.xp % 6
      label(titleFor(a), x, y + 8, 16, { weight: 600 })
      label('LV ' + format(a.level) + '   /   ' + value + ' OF 6', r, y + 8, 12, { align: 'right', mono: true })
      y += 32
      preview([a], h < 730 ? 90 : h < 850 ? 115 : 138)
      input('name', L('Name', '名字'), a.name, (v) => (a.name = v), { max: 12, submit: persist })
      const cell = l / 6
      Object.keys(species).forEach((key, i) => {
        const px = x + (i % 6) * cell,
          py = y + Math.floor(i / 6) * (cell * 0.87)
        const anim = { ...a, species: key, color: species[key][1] }
        const hot = hit('animal-' + key, titleFor(anim), px, py, cell, cell * 0.87, () => {
          a.species = key
          a.color = species[key][1]
        })
        if (hot || key === a.species) {
          box(px, py, cell, cell * 0.87, wash)
          rule(px, py + cell * 0.87, px + cell, py + cell * 0.87, ink, 1.7)
        }
        portrait(c, anim, px + cell / 2, py + cell * 0.435, cell * 0.52, s.t, 0, 0, 0, 0, 0)
      })
      y += cell * 1.74 + 15
      swatches.forEach((co, i) => {
        const px = x + (l * (i + 0.5)) / swatches.length
        const hot = hit('ink' + i, co, px - 16, y, 32, 35, () => (a.color = co))
        if (a.color.toLowerCase() === co || hot) {
          point(px, y + 16, 13, ink)
          point(px, y + 16, 11.5, paper)
        }
        point(px, y + 16, 9, co)
      })
      y += 49
      button(L('Save', '保存'), persist, { primary: true })
      const twins = [
        [L('Export .js', '导出 .js'), download],
        [L('Import .js', '导入 .js'), chooseFile],
      ]
      for (const [i, [name, fn]] of twins.entries()) {
        const px = x + i * l * 0.5
        const hot = hit(name, name, px, y, l * 0.5, 46, fn)
        label(name, px + l * 0.25, y + 22, 14, { align: 'center', color: hot ? spot : ink })
      }
      rule(m, y + 10, m, y + 34, line)
      y += 46
      rule(x, y, r, y, line)
      button(L('Feed', '投喂'), () => action({ type: 'feed' }), { icon: 'feed', compact: true })
      button(L('Feed with tokens', '按用量投喂'), () => open('usage', {}), {
        compact: true,
        detail: me.today.earned + ' / ' + me.today.limit,
      })
      button(L('Settings', '园区管理'), manage, { compact: true })
    }
    if (
      [
        'other',
        'library',
        'journal',
        'publish',
        'post',
        'excerpt',
        'talks',
        'chat',
        'ability',
        'myfeed',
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
        m,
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
        notify,
        ask,
        clipboard,
        action,
        call,
        ability,
        local,
        edit,
        status,
        titleFor,
      })
    }
    if (page === 'gift') {
      title = L('Gift to ', '赠送给 ') + d.pet.name
      preview([me.pet])
      block(
        L(
          'They can collect this version of your animal or keep a standalone p5 sketch. Subsequent edits stay with you.',
          '对方可以收藏此刻的动物，或下载独立 p5 草图。之后改造型不会影响这份礼物。',
        ),
      )
      button(L('Confirm gift', '确认赠送'), () => action({ type: 'gift', target: d.pet.id }), { primary: true })
    }
    if (page === 'usage') {
      title = L('Feed', '投喂')
      const feed = () => {
        if (!/^\d+$/.test(d.amount || '')) throw Error(L('Enter a number.', '请输入用量数字。'))
        return action({ type: 'feed', tokens: Number(d.amount) })
      }
      block(
        L(
          'Optional. Enter a token count you know. Zoo never reads your conversation or your bill.',
          '可选填本次用量，Zoo 不会读取对话和账单。',
        ),
      )
      input('tokens', L('Token count', '用量'), d.amount || '', (v) => (d.amount = v), {
        type: 'numeric',
        max: 8,
        placeholder: '1200',
        submit: feed,
      })
      block(
        L(
          '1,000 or more adds 2. 10,000 or more adds 3. The same daily limit of 6 applies to all feeding.',
          '1,000 起 +2，10,000 起 +3，每日最多 6 点成长。',
        ),
      )
      button(L('Feed', '投喂'), feed, { primary: true })
    }
    if (page === 'visit') {
      title = L('Visit', '串门')
      const visit = () => action({ type: 'visit', code: (d.code || '').trim().toUpperCase() })
      input('invite', L('Invite code', '邀请码'), d.code || '', (v) => (d.code = v.toUpperCase()), {
        max: 8,
        submit: visit,
        placeholder: '00000000',
      })
      block(
        L(
          'Your animal will stay for 24 hours. Recall it at any time in Settings.',
          '动物会在那里停留 24 小时，随时可从园区管理召回。',
        ),
      )
      button(L('Enter', '进入'), visit, { primary: true })
      button(L('Import .js', '导入 .js'), chooseFile)
    }
    if (page === 'invite') {
      title = L('Invite', '邀请')
      caption(L('YOUR SPACE   /   INVITE CODE', '我的园区   /   邀请码'))
      label(me.inviteCode, x, y + 36, slim ? 46 : 57, { mono: true })
      y += 92
      if (me.open) {
        button(L('Copy code', '复制邀请码'), () => clipboard(me.inviteCode), { primary: true })
        button(L('Copy invite link', '复制邀请链接'), () => clipboard(me.homeUrl), { icon: 'out' })
      } else
        button(
          L('Open space', '开放园区'),
          async () => {
            await set('access', { open: true })
          },
          { primary: true },
        )
      button(L('Settings', '园区管理'), manage)
      gap(20)
      block(
        L(
          'Anyone with the code can view your space. Reset the code to end existing visits.',
          '知道邀请码即可查看园区。重置邀请码会让访客离开。',
        ),
      )
      if (['localhost', '127.0.0.1'].includes(location.hostname))
        block(
          L(
            'This server is local. Try the link in a private window on this computer.',
            '当前服务器在本机，可在本机的隐身窗口打开链接。',
          ),
        )
    }
    if (page === 'manage') {
      title = L('Settings', '园区管理')
      caption(L('RECEIVE LINKS AND EDITIONS FROM', '接收链接和礼物'))
      group(
        [
          ['park', L('Anyone', '同园动物')],
          ['mutual', L('Mutuals', '互相挥手')],
          ['off', L('No one', '暂停')],
        ],
        me.receive,
        (mode) => use(set, 'receive', { mode }),
      )
      block(
        L(
          'Mutuals are animals you exchanged waves with in the past 30 days.',
          '互相挥手指近 30 天内获得过双人合照的动物。',
        ),
      )
      button(me.open ? L('Close space', '关闭园区') : L('Open space', '开放园区'), () =>
        me.open
          ? ask(L('End all visits to your space?', '请走所有访客？'), async () => {
              await set('access', { open: false })
              manage()
            })
          : set('access', { open: true }),
      )
      button(L('Reset invite code', '重置邀请码'), () =>
        ask(L('Current visitors will leave and old links will expire.', '清退访客并让旧邀请失效。'), async () => {
          await set('rotate')
          open('invite')
        }),
      )
      button(L('Recall all visits', '召回所有投影'), () => action({ type: 'recall' }), {
        detail: format(me.away),
      })
      for (const a of me.blocked)
        button(L('Unblock ', '解除屏蔽 ') + a.name, () => set('block', { target: a.id, blocked: false }), {
          key: a.id,
        })
    }
    if (page === 'confirm') {
      title = L('Confirm', '请确认')
      block(d.message, { color: ink, size: 17 })
      button(L('Confirm', '确认'), d.fn, { primary: true })
      button(L('Cancel', '取消'), close)
    }
    if (page === 'inbox') {
      title = L('Inbox', '足迹')
      const tab = d.tab || 'all'
      group(
        [
          ['all', L('All', '全部')],
          ['share', L('Links', '链接')],
          ['duet', L('Duets', '合照')],
          ['gift', L('Gifts', '礼物')],
        ],
        tab,
        (t) => {
          d.tab = t
          s.scroll = 0
        },
      )
      const items = me.inbox.filter((e) => tab === 'all' || tab === e.type)
      if (!items.length)
        block(L('Nothing here yet. Wave to an animal in the field.', '这里还没有足迹，去广场向动物挥手吧。'))
      for (const e of items) {
        const hh = e.link ? 113 : 77
        const hot = hit('event' + e.id, e.message, x, y, l, hh, () => open('event', { event: e, tab }))
        if (y + hh > top && y < h) {
          const date = new Date(e.at)
          const time =
            format(date.getMonth() + 1) +
            '/' +
            format(date.getDate()) +
            '   ' +
            format(date.getHours()) +
            ':' +
            format(date.getMinutes())
          label(time, x, y + 21, 11, { mono: true, color: muted })
          label(e.link?.domain || e.type.toUpperCase(), r, y + 21, 11, {
            mono: true,
            align: 'right',
            color: muted,
            max: l - 115,
          })
          label(e.message, x, y + 49, 14, { color: hot ? spot : ink, max: l - 32 })
          glyph('right', r - 10, y + 49, 17, hot ? spot : ink)
          if (e.link) label(e.link.title || e.link.domain, x, y + 80, 16, { weight: 600, max: l - 8 })
          rule(x, y + hh, r, y + hh, line, 0.8)
        }
        y += hh
      }
      gap(21)
      block(L('Up to 80 entries from the past 30 days.', '显示最近 30 天内的 80 条足迹。'))
    }
    if (page === 'event') {
      const e = d.event
      title = e.pair
        ? L('Duet', '双人合照')
        : e.gift
          ? L('Gift', '礼物')
          : e.link
            ? L('Link', '链接')
            : L('Inbox', '足迹')
      caption(new Date(e.at).toLocaleString(s.language === 'zh' ? 'zh-CN' : 'en-US'))
      block(e.message, { color: ink, size: 17 })
      if (e.pair || e.gift) {
        preview(e.pair || [e.gift], slim ? 180 : 254)
        if (e.gift && e.target === me.pet.id && !e.collected)
          button(
            L('Collect', '收藏'),
            async () => {
              const result = await net.api('collect', { event: e.id })
              await enter('me')
              notify(result.message)
            },
            { primary: true },
          )
        button(L('Download .js', '下载 .js'), () => net.download(e.id), { icon: 'save', primary: !!e.pair })
      }
      if (e.link) {
        const { url, title: headline, domain } = e.link
        block(headline || domain, { size: 21, color: ink })
        block(url, { mono: true, shade: true, size: 13 })
        button(L('Open link', '打开链接'), () => window.open(url, '_blank', 'noopener,noreferrer'), {
          primary: true,
          icon: 'out',
        })
        button(L('Copy link', '复制链接'), () => clipboard(url))
      }
      const other = park.animals.find((a) => !a.mine && a.id === (e.from === me.pet.id ? e.target : e.from))
      if (other) button(other.name, () => select(other))
      gap()
      const back = () => open('inbox', { tab: d.tab })
      button(L('Back to inbox', '返回足迹'), back, { icon: 'back' })
      button(
        L('Hide from my inbox', '从我的足迹隐藏'),
        async () => {
          await set('hide', { event: e.id })
          back()
        },
        { color: muted, icon: 'cross' },
      )
    }
    if (page === 'manual') {
      title = L('Connect AI', '连接 AI')
      group(
        [
          ['codex', 'Codex'],
          ['gpt', 'ChatGPT'],
          ['claude', 'Claude Code'],
          ['hook', 'Webhook'],
        ],
        d.tab,
        (t) => {
          d.tab = t
          d.confirm = false
          s.error = ''
          s.scroll = 0
        },
      )
      const hook = d.tab === 'hook',
        scope = hook ? 'hook' : 'mcp'
      const secret = s.secrets[scope]
      const exists = hook ? me.hasHook : me.hasMcp
      const url = location.origin + (hook ? '/webhook' : '/mcp/' + me.pet.id)
      const cli = hook
        ? 'printf \'Authorization: Bearer %s\\n\' "$ZOO_HOOK" | curl ' +
          url +
          ' -H @- -H "Content-Type: application/json" -d \'{"type":"feed","eventId":"hello-1"}\''
        : 'ZOO_ANIMAL=' + me.pet.id + ' node scripts/connect.mjs ' + d.tab
      caption(hook ? 'HTTP POST' : 'MCP   /   STREAMABLE HTTP')
      block(url, { mono: true, color: ink, size: 13 })
      block(
        hook
          ? L(
              'Use a separate key for your webhook. Each unique event ID is counted once.',
              'Webhook 单独使用一个密钥。相同的事件 ID 只计一次。',
            )
          : L(
              'Two tools only. Change your animal’s appearance or publish a public link. Keep the key private.',
              '只有两个工具，改自己动物的形象、向所有人发布链接。请保管好密钥。',
            ),
      )
      if (d.tab === 'gpt') {
        block(
          L(
            'This prototype uses a local URL and a Bearer key. A hosted ChatGPT connector needs a reachable service and compatible authorization. It cannot connect directly to this local server.',
            '当前是本机地址和 Bearer 密钥。云端 ChatGPT 连接器需要可访问的服务及兼容的授权方式，当前不能直连本机。',
          ),
        )
      } else {
        const generate = async () => {
          if (d.busy) return
          if (exists && !d.confirm) {
            d.confirm = true
            return
          }
          d.busy = true
          try {
            const { token } = await net.api('credential', { scope })
            if (s.data === d) {
              s.secrets[scope] = token
              d.confirm = false
            }
            await net.refresh()
          } finally {
            d.busy = false
          }
        }
        if (secret) {
          button(L('Copy key', '复制密钥'), () => clipboard(secret), { primary: true, icon: 'out' })
          block(L('Copy before closing. Keep it out of chat.', '关闭前请复制密钥。不要把密钥发到聊天里。'))
        } else {
          if (d.confirm)
            block(L('The previous key will stop working immediately.', '旧密钥将立即失效。'), { color: spot })
          button(
            d.busy
              ? '…'
              : d.confirm
                ? L('Confirm replacement', '确认重置')
                : exists
                  ? L('Replace key', '重置密钥')
                  : L('Generate key', '生成密钥'),
            generate,
            { primary: true },
          )
          if (d.confirm) button(L('Cancel', '取消'), () => (d.confirm = false))
        }
        gap(22)
        caption(L('TERMINAL', '终端'))
        block(
          hook
            ? L(
                'Set ZOO_HOOK to your webhook key in the terminal, then try this example.',
                '在终端设置环境变量 ZOO_HOOK 为你的 Webhook 密钥，然后运行示例。',
              )
            : L(
                'Run from the Zoo folder. Paste the key at the hidden prompt.',
                '在 Zoo 项目目录执行。终端提示时粘贴密钥，输入会隐藏。',
              ),
        )
        block(cli, { mono: true, size: 12, shade: true, color: ink })
        button(L('Copy command', '复制命令'), () => clipboard(cli), { icon: 'out' })
        button(L('Copy endpoint', '复制地址'), () => clipboard(url), { icon: 'out' })
        if (!hook) {
          gap(21)
          caption(L('FIRST MESSAGE', '第一句'))
          block(L('Change my Zoo animal to a blue cat.', '把我的 Zoo 动物改成一只蓝色的猫。'), {
            shade: true,
            color: ink,
          })
        }
      }
    }
    if (page === 'studio') {
      title = L('Studio', '工作室')
      const light = theme === dayTheme
      group(
        [
          ['light', L('Paper', '日间')],
          ['dark', L('Ink', '夜间')],
        ],
        light ? 'light' : 'dark',
        (t) => {
          if ((t === 'light') !== light) setTheme()
        },
        'theme',
      )
      const pct = (v) => Math.round(v * 100) + '%'
      slider(L('Playback speed', '播放速度'), 'speed', 0, 2, 0.05, (v) =>
        v === 0 ? L('Paused', '暂停') : v.toFixed(2) + '×',
      )
      slider(L('Animal size', '动物大小'), 'scale', 0.7, 1.3, 0.05, pct)
      slider(L('Line intensity', '线条浓度'), 'lines', 0, 1.6, 0.05, pct)
      slider(L('Tide clock', '潮汐时钟'), 'offset', -12, 12, 0.5, (v) =>
        v === 0 ? L('Local time', '本地时间') : (v > 0 ? '+' : '') + v + ' h',
      )
      block(
        L(
          'The field follows your local clock. These controls affect this screen only. Visits and deliveries keep running.',
          '场景跟随本地时间。调节只改变你的画面，来访和消息仍然继续。',
        ),
        { size: 13 },
      )
      button(
        L('Hide controls', '隐藏控件'),
        () => {
          close()
          s.clean = true
        },
        { detail: 'SPACE' },
      )
      button(L('Save print .png', '保存画面 .png'), save, { detail: 'S', icon: 'save' })
      button(s.sound ? L('Mute', '静音') : L('Enable sound', '开启声音'), sound, { detail: 'M' })
      button(L('中文', 'EN'), translate)
      button(L('New conversation', '新对话信号'), () => {
        close()
        local.conversation()
      })
      block(
        L(
          'Triggers enabled greetings after an hour without a new Zoo conversation. No chat text is read.',
          '一小时没有新对话时触发已启用的问候。不读取对话内容。',
        ),
        { size: 13 },
      )
      button(L('Reset view', '重置画面'), () => {
        Object.assign(s, {
          offset: 0,
          scale: 1,
          lines: 1,
          speed: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1,
        })
        if (!light) setTheme()
      })
      button(L('About Zoo', '关于 Zoo'), () => open('about'))
    }
    if (page === 'about') {
      title = L('About Zoo', '关于 Zoo')
      block(
        L(
          'A shared p5.js sketch for the intervals between conversations.',
          '在对话的间隙，来一幅共享的 p5.js 草图里相遇。',
        ),
        { size: 23, color: ink },
      )
      block(
        L(
          'Visit the Library to subscribe or adopt. Publish a link for your readers. To talk, move your animal near a friend, then both choose Agree to chat.',
          '在动物库订阅或领养其他动物。在动态发布一条公开链接。想聊天时，双方先靠近，再各自点同意。',
        ),
      )
      button(L('Your animal', '我的动物'), edit, { primary: true })
      button(L('Invite', '邀请'), () => open('invite'))
      button(L('Studio', '工作室'), () => open('studio'), { detail: 'F1' })
      button(
        L('Open p5.js editor', '打开 p5.js 编辑器'),
        () => window.open('https://editor.p5js.org/', '_blank', 'noopener,noreferrer'),
        { icon: 'out' },
      )
      gap(25)
      block(
        L(
          'Space hides controls. S saves a print. M toggles sound. Press Escape to return.',
          '空格隐藏控件，S 保存画面，M 切换声音，Esc 返回。',
        ),
      )
    }
    c.restore()
    s.limit = Math.max(0, y + s.scroll + 28 - h)
    s.scroll = clamp(s.scroll, 0, s.limit)
    if (s.limit) {
      const rail = h - top,
        thumb = (rail * rail) / (rail + s.limit)
      box(w - 6, top + ((rail - thumb) * s.scroll) / s.limit, 2, thumb, muted)
    }
    label(title, x, headerY, slim ? 26 : 30, { weight: 550, max: l - 48 })
    rule(x, top - 1, r, top - 1, ink, 0.95)
    const closing = ui.hit('close', L('Close', '关闭'), r - 37, headerY - 21, 46, 42, close)
    glyph('cross', r - 12, headerY, 25, closing ? spot : ink)
    if (s.error) {
      box(x, h - 66, l, 46, ink)
      label(s.error, x + 13, h - 43, 14, { color: paper, max: l - 30 })
    }
  }
}
