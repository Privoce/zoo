import { legacySite, site } from './origins.js'
import { portrait } from './animals.js'
import { starterChoices } from './starter.js'
import { edition } from './edition.js'
import {
  chatPrompt,
  designPreview,
  editPrompt,
  offlinePrompt,
  publicationPrompt,
  readReply,
  setupPrompt,
} from './design.js'
import { preview as summarize, previewText } from './preview.js'

const cache = new Map()
let inFlight = 0

const origin = () => (window.zooPet || window.zooSnapshot ? site : location.origin)

function card(post, language, remote = false) {
  const key = JSON.stringify([post.id, post.url, post.title, post.category, language])
  let data = cache.get(key)
  if (!data) {
    data = { title: post.title, domain: post.domain, summary: '', kind: post.category, source: 'link' }
    if (cache.size >= 60) cache.delete(cache.keys().next().value)
    cache.set(key, data)
    summarize(post, { loadMedia: false, language }).then((value) => {
      if (!data.loaded) Object.assign(data, value)
    })
  }
  if (remote && !data.loaded && !data.loading && inFlight < 3) {
    inFlight++
    data.loading = true
    summarize(post, { loadMedia: true, language })
      .then((value) => {
        if (!data.pasted) Object.assign(data, value)
      })
      .finally(() => {
        inFlight--
        data.loading = false
        data.loaded = true
      })
  }
  return data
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
  ability,
  local,
  net,
}) {
  const { page, data: d, me, library, widget } = s
  const { ink, muted, spot, line } = theme
  const { label, rule, glyph } = ui
  const find = (id) => library.animals.find((a) => a.id === id)
  const safeOpen = (url) => (widget ? widget.open(url) : window.open(url, '_blank', 'noopener,noreferrer'))
  const profileLink = (author) => () => safeOpen((widget?.origin ?? origin()) + '/@' + author.handle)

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

  function story(post, detail = false) {
    const y = getY()
    // Painting an RSS update must never fetch a newly substituted destination.
    // Only a click on the displayed URL's preview action starts a request.
    const data = card(post, s.language)
    portrait(p, post.author, x + 17, y + 16, 29, s.t, {}, 0, 0, 0)
    label(post.author.name, x + 45, y + 16, 15, { max: l - 80 })
    gap(44)
    if (data.image) {
      const scale = Math.min(l / data.image.width, Math.min(340, h * 0.42) / data.image.height, 1)
      const width = data.image.width * scale
      const height = data.image.height * scale
      c.drawImage(data.image, x + (l - width) / 2, getY(), width, height)
      gap(height + 15)
    }
    block(data.title, { color: ink, size: detail ? 21 : 18 })
    if (data.summary) block(data.summary)
    if (!detail) {
      const hot = hit('p' + post.id, data.title, x, y, l, getY() - y, () => open('post', { id: post.id }))
      glyph('right', r - 10, y + 16, 17, hot ? spot : ink)
      rule(x, getY(), r, getY(), line, 0.7)
      gap(15)
    }
    return data
  }
  async function setAdopted(a, adopted) {
    if (d.busy) return
    d.busy = true
    try {
      await set('adoption', { target: a.id, adopted })
      if (!adopted) local.set(a, null, false)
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
    function exportSketch() {
      if (!widget) return net.download(pet)
      // Sandboxed widgets cannot initiate a file download. A published
      // edition already has a public URL. Keep private code in this device.
      const card = net.publicCard(pet)
      if (card) return safeOpen(widget.origin + '/feed/' + card.id + '.js')
      return clipboard(edition([pet]), L('Sketch copied. Save as sketch.js', '画作已复制，请另存为 sketch.js'))
    }
    return [
      { title: L('Copy feed link', '复制动态链接'), run: () => copyLink('feed') },
      { title: abilityTitle, run: localAbility },
      { title: L('Copy MCP link', '复制 MCP 链接'), run: () => copyLink('mcp') },
      { title: L('Export .js', '导出 .js'), icon: 'save', run: exportSketch },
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
      {
        title: L('Choose a starter', '选择初始动物'),
        run: () => open('starters', { original: pet, choices: starterChoices(pet) }),
      },
      { title: L('Edit', '编辑'), run: () => open('edit') },
      { title: publishTitle, run: () => open('publish') },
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
    if (feeds.some((a) => a.feedState === 'stale')) {
      block(
        posts.length
          ? L('Could not refresh. Showing saved posts.', '暂时无法刷新，正在显示已保存的动态。')
          : L('Could not refresh the feed.', '暂时无法刷新动态。'),
      )
    } else if (!posts.length) {
      const pets = source ? [source] : feeds.length ? feeds.slice(0, 3) : [me.pet]
      if (feeds.some((a) => a.feedState === 'pending')) emptyFeed(pets, L('Loading…', '正在读取…'))
      else if (!feeds.length) emptyFeed(pets, L('No animals adopted yet.', '还没有领养动物。'))
      else if (source)
        emptyFeed(pets, L('No news from ' + source.name + ' yet.', source.name + ' 暂时没有新动态。'))
      else emptyFeed(pets, L('No news from your animals yet.', '动物们暂时没有新动态。'))
    }
    const limit = d.limit || 10
    for (const post of posts.slice(0, limit)) story(post)
    if (posts.length > limit) button(L('More', '更多'), () => (d.limit = limit + 10))
    return feedTitle(source)
  }
  if (page === 'post' || page === 'excerpt') {
    const post = library.posts.find((p) => p.id === d.id)
    if (!post) {
      block(L('This link is no longer in the feed.', '这条链接已从动态中移除。'))
      return feedTitle(post?.author)
    }
    if (page === 'excerpt') {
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
            Object.assign(card(post, s.language), value, { loaded: true, pasted: true })
            if (s.data === d) open('post', { id: d.id })
          } finally {
            d.busy = false
          }
        },
        { primary: true },
      )
      return L('Summary', '摘要')
    }
    const data = story(post, true)
    block(post.url, { mono: true, size: 12 })
    button(L('Open link', '打开链接'), () => safeOpen(post.url), { primary: true, icon: 'out' })
    if (widget || net.standalone) return feedTitle(post?.author)
    if (!data.loaded && !data.loading) {
      gap()
      block(L('Loading a preview shares your IP with the site.', '加载预览会向原站透露你的 IP 地址。'))
      button(L('Load preview', '加载预览'), () => card(post, s.language, true), { icon: 'out' })
    } else if (data.loading) caption(L('Loading…', '正在读取…'))
    else if (data.source === 'link') {
      gap()
      block(L('Preview unavailable.', '暂时无法加载预览。'))
      button(L('Retry preview', '重试预览'), () => {
        data.loaded = false
        card(post, s.language, true)
      })
    }
    if (!data.loading && data.source !== 'page' && data.source !== 'ai')
      button(L('Summarize pasted text', '粘贴正文生成摘要'), () => open('excerpt', { id: d.id, url: post.url }))
    return feedTitle(post?.author)
  }
  if (page === 'ability') {
    const owner = d.pet.id === me.pet.id
    const a = find(d.pet.id)
    const v = d.definition
    const title = abilityTitle
    if (!a || (!owner && (!a.revision || a.revision !== d.revision))) {
      block(L('Ability changed. Reopen this animal.', '能力已更改，请重新打开。'))
      return title
    }
    if (a.id === 'creator_suhan1996') {
      block(
        L(
          'After an hour without a new conversation, Capybara greets you in the next one.',
          '当用户一小时没有新对话，出现新对话时，向他问好！',
        ),
      )
      return title
    }
    const triggers = [
      ['idle', L('After 1 h', '间隔一小时')],
      ['post', L('New post', '新动态')],
      ['arrival', L('Open Zoo', '打开 Zoo')],
    ]
    if (owner) {
      group(triggers, v.trigger, (t) => (v.trigger = t))
      input('prompt', L('Prompt', '提示词'), v.prompt, (text) => (v.prompt = text), { max: 320 })
      input('line', L('Default line', '默认台词'), v.line, (text) => (v.line = text), { max: 80 })
      button(
        L('Save', '保存'),
        async () => {
          await set('ability', { trigger: v.trigger, prompt: v.prompt, line: v.line })
          close()
        },
        { primary: true },
      )
    } else {
      caption(a.name + '   /   ' + triggers.find(([t]) => t === v.trigger)?.[1])
      block(v.prompt, { shade: true, color: ink, size: 16 })
      caption(L('Default line', '默认台词'))
      block(v.line, { color: ink })
      const on = local.enabled(a)
      if (!on) block(L('Allow local AI to write a line for this animal?', '允许本机 AI 为这只动物生成一句台词？'))
      button(on ? L('Disable here', '本机停用') : L('Enable here', '本机启用'), () => local.set(a, v, !on), {
        primary: true,
      })
    }
    return title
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
    block(
      L(
        'Send this prompt to a friend. They can paste it into ChatGPT, Codex, or their favorite AI chat.',
        '把这段提示词发给朋友，让他们粘贴到 ChatGPT、Codex 或常用的 AI 对话里。',
      ),
      { color: ink, size: 17 },
    )
    const url = text.split('\n').at(-1)
    const size = Math.min(15, Math.floor((15 * (l - 26)) / ui.width(url, 15, 450)))
    block(text, { shade: true, size: Math.max(13, size), color: ink })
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
    const copy = L('Copy prompt', '复制提示词')
    if (widget && (d.blocked || !navigator.clipboard?.writeText)) {
      button(L('Open in browser', '在浏览器打开'), () => safeOpen(widget.origin + '/viewer.html?invite'), {
        icon: 'out',
        primary: !d.native,
      })
    } else {
      button(
        copy,
        async () => {
          try {
            await clipboard(text, L('Prompt copied', '提示词已复制'))
          } catch {
            if (widget) d.blocked = true
            else window.prompt(copy, text)
          }
        },
        { primary: !d.native, icon: 'copy' },
      )
    }
    return title
  }
  function copyChat(prompt) {
    const title = L('Copy prompt', '复制提示词')
    button(
      title,
      async () => {
        const text = prompt()
        try {
          await clipboard(text, L('Paste into ChatGPT', '粘贴到 ChatGPT'))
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
    button(L('Connect with MCP', '通过 MCP 连接'), () => open('plugins'))
    return 'ChatGPT'
  }
  if (page === 'plugins') {
    const endpoint = site + '/mcp'
    const fit = (l * 15) / ui.width(endpoint, 15, 450, true)
    const display = fit < 12 ? site + '\n/mcp' : endpoint
    block(
      L(
        'Custom MCP setup needs an eligible ChatGPT workspace on the web. On Free or mobile, use the browser version.',
        '添加自定义 MCP 需要有权限的 ChatGPT 工作区和网页版。免费版或手机用户可以直接用浏览器玩。',
      ),
      { color: ink },
    )
    block(display, { color: ink, size: Math.max(12, Math.min(15, Math.floor(fit))), mono: true })
    button(
      L('Copy link & open Plugins', '复制链接并打开插件页'),
      () => {
        const copied = clipboard(endpoint)
        safeOpen('https://chatgpt.com/plugins')
        return copied
      },
      { primary: true, icon: 'out' },
    )
    gap(16)
    block(
      L(
        '1. Select + → Add custom MCP server. Paste the link and name it Zoo.',
        '1. 点「+」添加自定义 MCP 服务器，粘贴链接，名称填 Zoo。',
      ),
    )
    block(
      L(
        '2. Choose No authentication. Review permissions, then create and install the plugin.',
        '2. 选择无需身份验证。查看权限后创建并安装插件。',
      ),
    )
    block(
      L(
        '3. Start a new chat, select @Zoo and ask “Show me my Zoo.”',
        '3. 在新对话中选择 @Zoo，说「打开我的动物园」。',
      ),
    )
    button(L('Play in this browser', '在浏览器里玩'), close)
    return 'ChatGPT'
  }
  function chatGuide(example, prompt, hint) {
    if (widget && (!widget.chatPrompt || d.manual)) {
      block(L('Ask in this chat', '在当前对话中说'))
      if (page === 'edit') {
        const { name, species, color } = me.pet
        block(
          L(
            `I’m editing my Zoo animal ${name} (${species}, ${color}).`,
            `我想修改我的 Zoo 动物 ${name}（${species}，${color}）。`,
          ),
        )
      }
      block(example, { size: 17, color: ink, shade: true })
      return
    }
    if (page === 'edit') block(example, { size: 17, color: ink, shade: true })
    if (widget) {
      button(
        L('Continue in chat', '在对话中继续'),
        async () => {
          if (d.busy) return
          const text = prompt()
          d.busy = true
          try {
            await widget.chatPrompt(text)
            if (s.data === d) close()
          } catch {
            d.manual = true
          } finally {
            d.busy = false
          }
        },
        { primary: true },
      )
    } else {
      block(hint)
      const desktop = page === 'edit' && net.localFiles
      button(
        desktop ? L('Copy desktop prompt', '复制电脑版提示词') : L('Copy prompt', '复制提示词'),
        () =>
          clipboard(
            prompt(),
            desktop
              ? L('Paste into your desktop chat', '粘贴到电脑上的 AI 对话中')
              : L('Paste into your AI chat', '粘贴到 AI 对话中'),
          ),
        { primary: true },
      )
    }
  }
  if (page === 'edit' && net.standalone) {
    const pet = me.pet
    block(
      L(
        `Copy the prompt into ChatGPT Free and describe how you’d like to change ${pet.name}.`,
        `把提示词粘贴到 ChatGPT 免费版，告诉它你想怎么改${pet.name}。`,
      ),
      { size: 17, color: ink },
    )
    if (pet.sketch) block(L('The prompt includes your p5 drawing code.', '提示词会带上你的 p5 绘图代码。'))
    copyChat(() => offlinePrompt(pet))
    gap(16)
    block(L('Paste the reply below to preview your changes.', '把回复粘贴到下方，预览修改效果。'))
    input('reply', L('Paste reply', '粘贴回复'), d.reply || '', (v) => (d.reply = v), { max: 26001 })
    button(
      L('Preview', '预览'),
      () => {
        const draft = designPreview(pet, readReply(d.reply))
        open('design', { original: pet, draft })
      },
      { primary: Boolean(d.reply?.trim()) },
    )
    return L('Edit character', '编辑动物')
  }
  if (page === 'edit') {
    block(
      net.localFiles
        ? L(
            `To edit ${me.pet.name}, open this Zoo folder in Codex or Claude Code on your computer. Paste the prompt, then preview and save here.`,
            `想改${me.pet.name}？在电脑上用 Codex 或 Claude Code 打开这个 Zoo 文件夹，粘贴提示词，再回到这里预览和保存。`,
          )
        : L(
            `Tell your AI what you’d like to change about ${me.pet.name}. Choose Save when the preview feels right.`,
            `告诉 AI 你想怎么改${me.pet.name}。预览满意后，点「保存」。`,
          ),
      { size: 17, color: ink },
    )
    if (me.pet.sketch && !net.localFiles)
      block(L('The prompt includes your p5 drawing code.', '提示词会带上你的 p5 绘图代码。'))
    chatGuide(
      L('“Give my animal a lavender coat.”', '「把我家动物的毛色改成淡紫色。」'),
      () =>
        editPrompt(me.pet, {
          inChat: Boolean(widget),
          viewer: net.localFiles || location.origin === legacySite ? location.origin : site,
        }),
      net.localFiles
        ? L(
            'ChatGPT mobile can’t open this folder directly. On your phone, use My character → Edit at zoo.voce.chat. Phone and computer saves are separate.',
            '手机上的 ChatGPT 无法直接打开这个文件夹。用手机浏览器打开 zoo.voce.chat，点「我的动物 → 编辑」。手机和电脑的存档相互独立。',
          )
        : L(
            'Paste the prompt into ChatGPT Free or your AI chat. Open the preview in this browser. On a phone, you may need to copy the link from the app.',
            '把提示词粘贴到 ChatGPT 免费版或其他 AI 对话里，再用当前浏览器打开预览。如果手机自动在 App 内打开链接，请复制链接到这个浏览器。',
          ),
    )
    return L('Edit character', '编辑动物')
  }
  if (page === 'publish' || page === 'share') {
    const publishing = page === 'publish'
    const ask = publishing
      ? L('“Publish my animal to Zoo.”', '「把我的动物发布到 Zoo。」')
      : L('“Share this link on my animal’s feed.”', '「把这条链接分享到我家动物的动态。」')
    const prompt = () => publicationPrompt(page, me.pet, L)
    block(
      publishing
        ? L(
            'Choose a public author name in chat and check the preview. Once you confirm, Zoo handles the review. Others can adopt your animal after approval.',
            '在对话中告诉 AI 你想怎么署名，核对预览后确认投稿。Zoo 会安排审核，通过后大家就能领养你的动物。',
          )
        : L(
            'Send a public link in chat and check the preview. Once you confirm, Zoo reviews the post before it appears in your animal’s feed.',
            '在对话中发一个公开链接，核对预览后确认提交。Zoo 审核通过后，链接就会出现在你家动物的动态里。',
          ),
      { size: 17, color: ink },
    )
    if (publishing && me.pet.sketch)
      block(L('Your drawing includes its code and comments.', '作品包含绘图源码和注释。'))
    gap(6)
    chatGuide(
      ask,
      prompt,
      publishing
        ? L(
            'Paste this prompt into ChatGPT or another AI connected to Zoo.',
            '把提示词粘贴到已连接 Zoo 的 ChatGPT 或其他 AI 对话中。',
          )
        : L(
            'Paste this prompt into the chat where you published your animal.',
            '把提示词粘贴到当初发布这只动物的对话中。',
          ),
    )
    return publishing ? publishTitle : shareTitle
  }
}
