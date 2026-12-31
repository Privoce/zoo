import { legacySite, site, startURL } from './origins.js'
import { portrait } from './animals.js'
import { starterChoices } from './starter.js'
import { publicLink } from './author.js'
import { chatPrompt, editPrompt, offlinePrompt, submissionDraft, submitCharacter, setupPrompt } from './design.js'
import { isPostImage, preview as summarize, previewText } from './preview.js'

const cache = new Map()
const safeOpen = (url) => window.open(url, '_blank', 'noopener,noreferrer')

function card(post, language) {
  const key = JSON.stringify([
    post.id,
    post.url,
    post.at,
    post.title,
    post.category,
    post.summary,
    post.titleZh,
    post.summaryZh,
    language,
  ])
  if (!cache.has(key)) {
    if (cache.size >= 60) cache.delete(cache.keys().next().value)
    const data = summarize(post, { language })
    const zh = language === 'zh'
    if (zh && post.titleZh) data.title = post.titleZh
    data.summary = (zh && post.summaryZh) || post.summary || ''
    data.date = new Date(post.at).toLocaleDateString(zh ? 'zh-CN' : 'en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    })
    cache.set(key, data)
  }
  return cache.get(key)
}

function byline(p, s, ui, L, post, data, x, y, width) {
  const { muted, spot } = s.theme
  portrait(p, post.author, x + 20, y, 36, s.t)
  ui.label(post.author.name, x + 51, y - 9, 16, { weight: 650, max: width - 51 })
  ui.glyph('repost', x + 58, y + 11, 15, spot)
  const credit = post.local ? L('Local pick', '本地精选') : L('Reposted', '转发')
  ui.label(credit + ' · ' + data.date, x + 72, y + 11, 13, { color: muted, max: width - 72 })
}

// Decode once per story. The image never enters the DOM or loads a remote URL.
const images = new WeakMap()
function thumbnail(post) {
  if (!post?.image) return
  if (!images.has(post)) {
    if (!isPostImage(post.image)) return
    const image = new Image()
    image.src = post.image
    images.set(post, image)
  }
  const image = images.get(post)
  if (image.complete && (!image.naturalWidth || image.naturalWidth * image.naturalHeight > 4000000)) return
  return image
}

function paintImage(c, image, x, y, w, h) {
  if (!image.complete) return
  const { naturalWidth: iw, naturalHeight: ih } = image
  // Keep tall posters intact. Fill the band with landscape photos.
  const fit = iw / ih < 1.35 ? Math.min : Math.max
  const scale = fit(w / iw, h / ih)
  const width = iw * scale
  const height = ih * scale
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  c.drawImage(image, x + (w - width) / 2, y + (h - height) / 2, width, height)
  c.restore()
}

// Both the animal's note and the feed open this same canvas surface.
// Only the explicit source action leaves Zoo.
export function drawRepost({ p, s, ui, L, back, open }) {
  const { width: w, height: h, drawingContext: c } = p
  const { ink, paper, spot, line, muted } = s.theme
  const { box, glyph, hit, label, rule } = ui
  const post = s.library.posts.find((item) => item.id === s.data.id)
  const data = post && card(post, s.language)
  const image = thumbnail(post)
  const alt = image && ((s.language === 'zh' && post.imageAltZh) || post.imageAlt)
  const title = data?.title || L('This link is no longer in the feed.', '这条链接已从动态中移除。')
  const short = h < 410
  const width = Math.min(466, w - 28)
  const pad = width < 370 ? 19 : 26
  const inner = width - pad * 2
  const font = short || width < 350 ? 23 : width < 410 ? 26 : 30
  const heading = ui.wrap(title, inner, font, 700)
  const body = ui.wrap(data?.summary || '', inner, 16)
  const lineH = Math.round(font * 1.12)
  const header = short ? 62 : 80
  const space = short ? 12 : 22
  const canSummarize = post && !post.summary && !post.summaryZh
  const footer = post ? (short ? 48 : 62) + (canSummarize ? 45 : 0) : 0
  const textHeight = space * 2 + heading.length * lineH + (body.length ? 14 + body.length * 23 : 0)
  const available = h - 24 - header - footer - textHeight
  const imageHeight = image
    ? Math.round(Math.min(width * 0.55, Math.max(short ? 105 : width * 0.37, available)))
    : 0
  const content = textHeight + imageHeight
  const height = Math.min(h - 24, header + content + footer)
  const left = Math.round((w - width) / 2)
  const top = Math.round((h - height) / 2)
  const x = left + pad,
    right = x + inner,
    bottom = top + height,
    end = bottom - footer
  const visible = Math.max(0, end - top - header)
  s.limit = Math.max(0, content - visible)
  s.scroll = Math.min(s.scroll, s.limit)
  const close = L('Close', '关闭')
  hit('outside', close, 0, 0, w, top, back)
  hit('outside', close, 0, bottom, w, h - bottom, back)
  hit('outside', close, 0, top, left, height, back)
  hit('outside', close, left + width, top, w - left - width, height, back)
  box(0, 0, w, h, 'rgba(25,26,25,.29)')
  box(left, top, width, height, paper)
  const center = top + header / 2
  if (post) byline(p, s, ui, L, post, data, x, center, inner - 34)
  const exit = hit('close', close, right - 32, center - 22, 44, 44, back)
  glyph('cross', right - 10, center, 22, exit ? spot : ink)
  if (!image || s.scroll > imageHeight) rule(x, top + header, right, top + header, line)
  c.save()
  c.beginPath()
  c.rect(left, top + header, width, visible)
  c.clip()
  if (image) paintImage(c, image, left, top + header - s.scroll, width, imageHeight)
  let y = top + header + imageHeight + space - s.scroll
  for (const text of heading) {
    label(text, x, y + lineH / 2, font, { weight: 700 })
    y += lineH
  }
  y += 14
  for (const text of body) {
    label(text, x, y + 11, 16, { weight: 450, color: muted })
    y += 23
  }
  c.restore()
  if (s.limit) {
    const thumb = (visible * visible) / content
    box(left + width - 6, top + header + ((visible - thumb) * s.scroll) / s.limit, 2, thumb, muted)
  }
  if (post) {
    rule(x, end, right, end, line)
    const action = L('Open link', '打开链接')
    const row = short ? 48 : 62
    const link = hit('source', action, x, end, inner, row, () => safeOpen(post.url))
    const color = link ? ink : spot
    label(data.domain, x, end + row / 2, 14, { max: inner - ui.width(action, 15, 600) - 38 })
    label(action, right - 23, end + row / 2, 15, { align: 'right', weight: 600, color })
    glyph('out', right - 8, end + row / 2, 18, color)
    if (canSummarize) {
      const text = L('Summarize pasted text', '粘贴正文生成摘要')
      const hover = hit('summary', text, x, bottom - 45, inner, 45, () =>
        open('excerpt', { id: post.id, url: post.url }),
      )
      label(text, x, bottom - 27, 14, { color: hover ? spot : muted })
      glyph('right', right - 8, bottom - 27, 17, hover ? spot : muted)
    }
  }
  return post ? [post.author.name, title, data.summary, data.domain, alt].filter(Boolean).join(' · ') : title
}

export function socialPages({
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
  getY,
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
  close,
  open,
  clipboard,
  replyControl,
  ability,
  local,
  net,
}) {
  const { page, data: d, me, library } = s
  const { ink, muted, spot, line } = theme
  const { label, rule, glyph } = ui
  const find = (id) => library.animals.find((a) => a.id === id)
  const profileLink = (author) => () => safeOpen((net.standalone ? site : location.origin) + '/@' + author.handle)

  const feedTitle = (animal) => (animal ? animal.name + L('’s Feed', ' 的动态') : L('Zoo Feed', '动物园动态'))

  function emptyFeed(animals, message) {
    const room = h - top
    const size = Math.min(154, room * 0.34, l / (animals.length + 0.7))
    const cy = top + (room - 48) * 0.43
    animals.forEach((pet, i) => {
      const offset = (i - (animals.length - 1) / 2) * size * 1.1
      drawPreview(pet, x + l / 2 + offset, cy, size)
    })
    const font = Math.min(17, (l * 17) / ui.width(message, 17))
    label(message, x + l / 2, cy + size * 0.66 + 24, font, { align: 'center', color: muted })
  }

  function story(post) {
    const y = getY()
    const data = card(post, s.language)
    byline(p, s, ui, L, post, data, x, y + 22, l - 32)
    gap(58)
    const image = thumbnail(post)
    if (image) {
      const height = Math.round(l * 0.55)
      if (getY() < h && getY() + height > top) paintImage(c, image, x, getY(), l, height)
      gap(height + 14)
    }
    block(data.title, { color: ink, size: 18 })
    if (data.summary) block(data.summary)
    caption(data.domain)
    const hot = hit('p' + post.id, data.title, x, y, l, getY() - y, () => open('post', { id: post.id }))
    glyph('right', r - 10, y + 22, 17, hot ? spot : ink)
    rule(x, getY(), r, getY(), line, 0.7)
    gap(15)
  }
  async function setAdopted(a, adopted) {
    if (d.busy) return
    d.busy = true
    try {
      await set('adoption', { target: a.id, adopted })
      if (!adopted) local.set(a, null, false)
      else if (s.data === d) await ability(a, true)
    } finally {
      d.busy = false
    }
  }
  if (page === 'library') {
    for (const a of library.animals) {
      if (!a.listed) continue
      const y = getY()
      const cy = y + 41
      const action = L('Adopt', '领养')
      const present = a.adopted || a.yours
      const hot = hit('who' + a.id, a.name, x, y, l - (present ? 0 : 94), 82, () =>
        select({ ...a, kind: 'library' }),
      )
      const ready =
        !present && hit('adopt' + a.id, action + ' ' + a.name, r - 94, y, 94, 82, () => setAdopted(a, true))
      if (y + 82 > top && y < h) {
        const size = slim ? 47 : 53
        const textX = x + (slim ? 60 : 70)
        const max = r - textX - 98
        portrait(p, a, x + size * 0.54, cy, size, s.t, {}, hot ? 0.5 : 0)
        label(a.name, textX, cy - 10, 17, { max, color: hot ? muted : ink, weight: 550 })
        label(a.author.name, textX, cy + 12, 13, { max, color: muted })
        if (present) {
          const status = a.yours ? L('Yours', '你的动物') : L('Adopted', '已领养')
          label(status, r - 19, cy, 13, { align: 'right', color: hot ? spot : muted })
          glyph('right', r - 6, cy, 13, hot ? spot : muted)
        } else {
          const col = ready ? spot : ink
          const offset = ui.width(action, 14, 550)
          glyph('plus', r - offset - 15, cy, 14, col)
          label(action, r, cy, 14, { weight: 550, align: 'right', color: col })
        }
        rule(x, y + 82, r, y + 82, line, 0.75)
      }
      gap(82)
    }
    if (library.gallery) {
      gap(18)
      button(L('Leave gallery', '退出画廊'), () => {
        net.gallery(false)
        close()
      })
    }
    return L('Adopt an animal', '领养动物')
  }
  const publishTitle = L('Ready to publish?', '想发布你的动物吗？')
  const shareTitle = L('Have something to share?', '有什么想分享的吗？')
  const abilityTitle = L('Local ability', '本地能力')
  function animalTools(pet) {
    async function copyLink(key) {
      const card = net.publicCard(pet)
      if (!card) return notify(L('No public link for this animal yet.', '这只动物还没有公开链接。'))
      try {
        await clipboard(card[key])
      } catch {
        // Some chat hosts disallow clipboard access. Show the exact public
        // address on the canvas without opening it or asking the AI to send it.
        if (s.data === d) open('link', { url: card[key], name: card.name })
      }
    }
    function localAbility() {
      if (pet.kind === 'imported')
        return notify(L('Imported drawings have no ability.', '导入的画作没有本地能力。'))
      if (pet.listed && !pet.adopted) return notify(L('Adopt this animal first.', '请先领养这只动物。'))
      return ability(pet)
    }
    return [
      { title: L('Copy feed link', '复制动态链接'), run: () => copyLink('feed') },
      { title: abilityTitle, run: localAbility },
      { title: L('Export .js', '导出 .js'), icon: 'save', run: () => net.download(pet) },
    ]
  }
  if (page === 'link') {
    block(d.url, { color: ink, mono: true })
    block(L('Clipboard access is blocked here.', '这里无法写入剪贴板。'))
    return d.name
  }
  if (page === 'menu') {
    const pet = me.pet
    const actions = [
      ...(local.enabled(pet)
        ? [{ title: L('Run ability', '使用能力'), run: () => ability(pet, false, true) }]
        : []),
      {
        title: L('Choose a starter', '选择初始动物'),
        run: () => open('starters', { original: pet, choices: starterChoices(pet) }),
      },
      { title: L('Edit', '编辑'), run: () => open('edit') },
      ...(net.chatPreview ? [] : [{ title: publishTitle, run: () => open('publish') }]),
      { title: shareTitle, run: () => open('share') },
    ]
    animalDetail({ ...pet, author: me.sketchAuthor }, actions, animalTools(pet), profileLink(me.sketchAuthor))
    return pet.name
  }
  if (page === 'other') {
    const a = find(d.pet.id) || d.pet
    const actions = []
    const remove = async () => {
      await set('remove', { target: a.id })
      close()
    }
    if (a.kind === 'imported') {
      actions.push({ title: L('Remove', '移除'), icon: 'minus', run: remove })
    } else if (a.listed) {
      if (a.adopted) {
        if (local.enabled(a))
          actions.push({ title: L('Run ability', '使用能力'), icon: 'right', run: () => ability(a, false, true) })
        actions.push(
          { title: L('Remove from my Zoo', '从我的动物园移除'), icon: 'minus', run: () => setAdopted(a, false) },
          { title: L('Feed', '动态'), icon: 'right', run: () => open('journal', { author: a.id }) },
        )
      } else if (a.yours) {
        // The owner may have returned to the starter with a guest card open.
        actions.push({ title: L('My character', '我的动物'), icon: 'right', run: () => select(a) })
      } else {
        actions.push({ title: L('Adopt', '领养'), icon: 'plus', run: () => setAdopted(a, true) })
      }
      if (!a.adopted && s.park.animals.some((pet) => pet.id === a.id && pet.kind === 'gallery'))
        actions.push({ title: L('Remove preview', '移除预览'), icon: 'minus', run: remove })
    }
    animalDetail(a, actions, animalTools(a), profileLink(a.author))
    return a.name
  }
  if (page === 'journal') {
    const source = find(d.author)
    const posts = d.author ? library.posts.filter((p) => p.author.id === d.author) : library.posts
    const feeds = library.animals.filter((a) => a.adopted && (!d.author || a.id === d.author))
    if (!posts.length) {
      const pets = source ? [source] : feeds.length ? feeds.slice(0, 3) : [me.pet]
      if (!feeds.length) emptyFeed(pets, L('No animals adopted yet.', '还没有领养动物。'))
      else if (source)
        emptyFeed(pets, L('No news from ' + source.name + ' yet.', source.name + ' 暂时没有新动态。'))
      else emptyFeed(pets, L('No news from your animals yet.', '动物们暂时没有新动态。'))
    }
    const limit = d.limit || 10
    for (const post of posts.slice(0, limit)) story(post)
    if (posts.length > limit) button(L('More', '更多'), () => (d.limit = limit + 10))
    return feedTitle(source)
  }
  if (page === 'excerpt') {
    const post = library.posts.find((p) => p.id === d.id)
    if (!post) {
      block(L('This link is no longer in the feed.', '这条链接已从动态中移除。'))
      return feedTitle(post?.author)
    }
    if (d.url !== post.url) {
      block(L('The link changed. Go back to review it.', '链接已更新，请返回查看。'))
      return feedTitle(post?.author)
    }
    input('text', L('Excerpt', '正文'), d.text || '', (v) => (d.text = v), { max: 6000 })
    button(
      L('Summarize locally', '本机摘要'),
      async () => {
        if (d.busy || !d.text?.trim()) return
        d.busy = true
        try {
          const value = await previewText(post, d.text, { language: s.language })
          Object.assign(card(post, s.language), { summary: value.summary })
          if (s.data === d) open('post', { id: d.id })
        } finally {
          d.busy = false
        }
      },
      { primary: true },
    )
    return L('Summary', '摘要')
  }
  if (page === 'invite') {
    const title = L('Share Zoo', '分享 Zoo')
    const text = setupPrompt(L)
    const payload = { title: 'Zoo', text }
    // Check support once per visit. Some embedded browsers restrict sharing.
    if (d.native === undefined) {
      d.native = false
      try {
        d.native = typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare(payload))
      } catch {
        // The copy action remains available without a native share sheet.
      }
    }
    block(L('Paste this into your AI chat.', '把这段话粘贴到 AI 对话里。'), {
      color: ink,
      size: 17,
    })
    block(text, { shade: true, size: 15, color: ink })
    if (d.native)
      button(
        L('Share…', '分享…'),
        async () => {
          if (d.busy) return
          d.busy = true
          try {
            await navigator.share(payload)
          } catch (error) {
            // Cancelling is intentional. Never write the clipboard as a side effect.
            if (error.name !== 'AbortError') d.native = false
          } finally {
            d.busy = false
          }
        },
        { primary: true, icon: 'share' },
      )
    function copy(label, value, success, primary) {
      button(
        label,
        async () => {
          try {
            await clipboard(value, success)
          } catch {
            window.prompt(label, value)
          }
        },
        { primary, icon: 'copy' },
      )
    }
    copy(L('Copy prompt', '复制提示词'), text, L('Prompt copied', '提示词已复制'), !d.native)
    copy(L('Copy link', '复制链接'), startURL, L('Link copied', '链接已复制'), false)
    return title
  }
  function copyChat(prompt) {
    const title = L('Copy prompt', '复制提示词')
    button(
      title,
      async () => {
        const text = prompt()
        try {
          await clipboard(
            text,
            page === 'connect'
              ? L('Paste into ChatGPT', '粘贴到 ChatGPT')
              : L('Paste into your AI chat', '粘贴到 AI 对话中'),
          )
        } catch {
          window.prompt(title, text)
        }
      },
      { primary: true, icon: 'copy' },
    )
  }
  if (page === 'connect') {
    block(L('Design an animal with ChatGPT Free', '用 ChatGPT 免费版设计动物'), { size: 18, color: ink })
    block(
      L(
        'Paste the prompt into a chat and describe your animal. Open the preview link in this browser, then tap Save. No plugin needed.',
        '将提示词粘贴到对话里，描述你想要的动物。用当前浏览器打开预览链接，点「保存」即可，无需安装插件。',
      ),
    )
    copyChat(() => chatPrompt())
    button(L('Play in this browser', '在浏览器里玩'), close)
    gap(26)
    block(L('On a computer', '在电脑上'), { size: 17, color: ink })
    block(
      L(
        'Open Zoo.html offline. In My character → Edit, copy the prompt, then paste the reply back into Zoo. Saves stay in this browser for this file. On a phone, use the browser version above.',
        '下载后双击 Zoo.html 即可离线玩。在「我的动物 → 编辑」复制提示词，把回复粘贴回来。存档只保存在打开此文件的浏览器里。手机请用上面的网页版。',
      ),
    )
    button(L('Download Zoo.html', '下载 Zoo.html'), () => location.assign('/Zoo.html'), { icon: 'save' })
    return 'ChatGPT'
  }
  if (page === 'edit') {
    const pet = me.pet
    const desktop = net.localFiles
    block(
      desktop
        ? L(
            `To edit ${pet.name}, open this Zoo folder in Codex, Cursor or Claude Code. Paste the prompt into that chat.`,
            `想改${pet.name}？用 Codex、Cursor 或 Claude Code 打开这个 Zoo 文件夹，把提示词粘贴到对话里。`,
          )
        : L(
            `Paste the prompt into your chat and tell your AI how to change ${pet.name}.`,
            `把提示词粘贴到 AI 对话里，告诉它你想怎么改${pet.name}。`,
          ),
      { size: 17, color: ink },
    )
    block(L('“Give my animal a lavender coat.”', '「把我家动物的毛色改成淡紫色。」'), {
      size: 17,
      color: ink,
      shade: true,
    })
    if (pet.sketch && !desktop)
      block(L('The prompt includes your p5 drawing code.', '提示词会带上你的 p5 绘图代码。'))
    if (desktop) {
      button(
        L('Copy desktop prompt', '复制电脑版提示词'),
        () =>
          clipboard(
            editPrompt(pet, { viewer: location.origin }),
            L('Paste into your desktop chat', '粘贴到电脑上的 AI 对话中'),
          ),
        { primary: true, icon: 'copy' },
      )
    } else {
      copyChat(() =>
        net.standalone
          ? offlinePrompt(pet)
          : editPrompt(pet, {
              viewer: location.origin === legacySite ? legacySite : site,
            }),
      )
    }
    gap(14)
    block(
      desktop
        ? L(
            'Open the preview in this tab. Save here to update your Zoo folder.',
            '用同一个标签页打开预览。点「保存」即可更新本地文件夹。',
          )
        : L(
            'Keep this same tab open. If your AI sends code, copy it and paste it here to preview.',
            '保留同一个标签页。若 AI 发来代码，复制后粘贴到这里预览。',
          ),
    )
    replyControl()
    if (s.error) {
      gap(10)
      block(s.error, { color: spot })
    }
    return L('Edit character', '编辑动物')
  }
  if (page === 'publish') {
    block(
      L(
        'Credit your drawing with a public name. You’ll see exactly what goes to Zoo before you send it.',
        '请为你的作品填写公开署名。提交前可以预览全部投稿内容。',
      ),
      { color: ink, size: 17 },
    )
    input('author', L('Public author name', '公开署名'), d.name || '', (v) => (d.name = v), { max: 36 })
    button(L('Review', '预览投稿'), () => open('review', { draft: submissionDraft(me.pet, d.name) }), {
      primary: true,
    })
    return publishTitle
  }
  if (page === 'review') {
    const { author, animal } = d.draft
    const size = Math.min(154, l * 0.5, h * 0.22)
    drawPreview(animal, x + l / 2, getY() + size / 2, size * 0.83)
    gap(size + 12)
    block(animal.name + ' · ' + animal.species + ' · ' + animal.color + '\n' + L('By ', '署名：') + author.name, {
      color: ink,
      size: 17,
      shade: true,
    })
    if (d.done) {
      block(
        L(
          'Zoo received your animal. It will be available to adopt after approval.',
          'Zoo 已收到你的投稿，审核通过后大家就能领养这只动物。',
        ),
      )
      button(L('Done', '完成'), close, { primary: true })
      return L('Submitted for review', '已提交审核')
    }
    block(
      L(
        'Your author name and drawing will be public on GitHub, even if your animal isn’t approved.',
        '署名和画作将在 GitHub 上公开，即使未通过审核也会保留记录。',
      ),
    )
    if (animal.sketch) block(animal.sketch, { size: 12, mono: true, shade: true })
    button(
      d.busy ? L('Sending…', '正在提交…') : L('Submit for review', '提交审核'),
      async () => {
        if (s.data !== d || d.busy || d.done) return
        if (JSON.stringify(submissionDraft(s.me.pet, author.name)) !== JSON.stringify(d.draft))
          throw Error(L('Your animal changed. Go back and review again.', '动物已更改，请返回重新预览。'))
        d.busy = true
        s.error = ''
        try {
          await submitCharacter(d.draft, net.localFiles || net.standalone)
          d.done = true
          if (s.data !== d) notify(L('Submitted for review', '已提交审核'))
        } catch (error) {
          if (s.data === d) s.error = error.message
          else notify(error.message)
        } finally {
          d.busy = false
        }
      },
      { primary: true },
    )
    return L('Review', '预览投稿')
  }
  if (page === 'share') {
    block(
      L(
        'Make a note to paste into a chat. It stays on this device until you share it.',
        '写一条可以粘贴到聊天里的分享。发出前，内容只留在这台设备上。',
      ),
      { color: ink, size: 17 },
    )
    input('url', L('Link', '链接'), d.url || '', (v) => (d.url = v), {
      max: 2048,
      type: 'url',
      placeholder: 'https://',
    })
    input('note', L('Note', '留言'), d.note || '', (v) => (d.note = v), { max: 300 })
    button(
      L('Copy link note', '复制分享内容'),
      () => {
        const link = publicLink(d.url?.trim() || '')
        if (!link) throw Error(L('Enter a public link.', '请输入公开链接。'))
        return clipboard(
          [me.pet.name, d.note?.trim(), link.href].filter(Boolean).join('\n'),
          L('Note copied', '已复制分享内容'),
        )
      },
      { primary: true, icon: 'copy' },
    )
    return shareTitle
  }
}
