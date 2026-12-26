import { portrait } from './animals.js'
import { profileURL, publicEmail } from './author.js'
import { initialPosition } from './positions.js'
import { preview as summarize, previewText } from './preview.js'

const cache = new Map()
let inFlight = 0
const repo = 'https://github.com/Privoce/zoo'
function card(post, language, remote = false) {
  const key = JSON.stringify([post.id, post.url, language])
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
}) {
  const { page, data: d, me, park, library } = s
  const { ink, muted, spot, line } = theme
  const { label, rule, glyph } = ui
  const find = (id) => library.animals.find((a) => a.id === id)
  const self = find(me.pet.id)
  const safeOpen = (url) => window.open(url, '_blank', 'noopener,noreferrer')
  const journal = (tab = 'follow') => open('journal', { tab })

  function story(post, detail = false) {
    const y = getY()
    const data = card(post, s.language, detail && d.load === post.id)
    portrait(c, post.author, x + 17, y + 16, 29, s.t, 0, 0, 0, 0, 0)
    label(post.author.name, x + 45, y + 16, 15, { max: l - 80 })
    gap(44)
    if (data.image) {
      const height = Math.min(185, l * 0.48)
      c.drawImage(data.image, x, getY(), l, height)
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
  if (page === 'library') {
    for (const a of library.animals) {
      if (a.id === me.pet.id || (!a.listed && a.mode === 'off')) continue
      const y = getY()
      const hot = hit('who' + a.id, a.name, x, y, l, 72, () => select({ ...a, kind: 'library' }))
      if (y + 72 > top && y < h) {
        const status =
          a.mode === 'adopt' ? L('Adopted', '已领养') : a.mode === 'follow' ? L('Following', '已订阅') : ''
        portrait(c, a, x + 25, y + 36, 42, s.t, 0, 0, 0, 0, 0)
        label(a.name, x + 63, y + (a.author ? 26 : 36), 17, { max: l - 164, color: hot ? spot : ink })
        if (a.author) label(a.author.name, x + 63, y + 49, 13, { max: l - 108, color: muted })
        if (status) label(status, r - 28, y + 36, 12, { align: 'right', color: muted })
        glyph('right', r - 10, y + 36, 18, hot ? spot : ink)
        rule(x, y + 72, r, y + 72, line, 0.75)
      }
      gap(72)
    }
    gap(18)
    if (me.hasAnimal) button(L('Publish to GitHub', '投稿到 GitHub'), () => open('submit'), { icon: 'out' })
    else button(L('Create my animal', '创建我的动物'), () => open('create'), { icon: 'plus' })
    button('RSS', () => journal())
    button('MCP', () => open('connect'))
    button(L('Import .js', '导入 .js'), chooseFile)
    return L('Library', '动物库')
  }
  if (page === 'other') {
    const a = find(d.pet.id) || d.pet
    if (slim || park.animals.length !== 1 || park.animals[0]?.id !== a.id) preview([a], slim ? 120 : 145)
    if (a.kind === 'imported') {
      button(L('Remove', '移除'), async () => {
        await set('remove', { target: a.id })
        close()
      })
      return a.name
    }
    if (a.author) button(a.author.name, () => safeOpen(profileURL(a.author)), { icon: 'out' })
    const subscribe = async (mode) => {
      if (d.busy) return
      d.busy = true
      try {
        await set('subscribe', { target: a.id, mode })
        if (mode === 'off') local.set(a, null, false)
      } finally {
        d.busy = false
      }
    }
    if (a.mode) {
      const followed = a.mode !== 'off'
      const founder = a.id === 'creator_suhan1996'
      if (followed) button('RSS', () => open('journal', { author: a.id }))
      if (!followed) button(L('Subscribe', '订阅'), () => subscribe('follow'), { primary: true, icon: 'plus' })
      if (!founder && a.mode === 'adopt') button(L('Stop adopting', '取消领养'), () => subscribe('follow'))
      else if (!founder) button(L('Adopt', '领养'), () => subscribe('adopt'))
      if (followed) {
        if (founder) {
          button('MCP', () => open('connect', { capi: true }))
        } else {
          button(L('Local ability', '本地能力'), () => ability(a), {
            detail: local.enabled(a) ? L('On', '开') : L('Off', '关'),
          })
        }
        button(L('Unsubscribe', '取消订阅'), async () => {
          await subscribe('off')
          close()
        })
      }
    }
    return a.name
  }
  if (page === 'publish' && me.hasAnimal) {
    const send = async () => {
      if (d.busy) return
      if (!d.url?.trim()) throw Error(L('Enter a URL.', '请填写网址。'))
      d.busy = true
      try {
        await set('publish', {
          url: d.url.trim(),
          title: d.title?.trim() || '',
          eventId: (d.eventId ??= crypto.randomUUID()),
        })
        journal('mine')
      } finally {
        d.busy = false
      }
    }
    input('url', 'URL', d.url || '', (v) => (d.url = v), { max: 2048, type: 'url', placeholder: 'https://' })
    input('title', L('Title', '标题'), d.title || '', (v) => (d.title = v), {
      placeholder: L('Optional', '选填'),
    })
    block(L('Your animal, this link and saved posts will be public.', '你的动物、此链接和保留的帖子都将公开。'))
    button(d.busy ? '…' : L('Publish', '发布'), send, { primary: true, icon: 'out' })
    return L('Share link', '分享链接')
  }
  if (page === 'journal') {
    const tab = me.hasAnimal ? d.tab || 'follow' : 'follow'
    if (me.hasAnimal && !d.author)
      group(
        [
          ['follow', L('Following', '订阅')],
          ['mine', L('Mine', '我的')],
        ],
        tab,
        (value) => {
          d.tab = value
          d.limit = 10
          s.scroll = 0
        },
      )
    const mine = tab === 'mine'
    const source = mine ? self : find(d.author)
    if (source?.listed) {
      button(L('Copy RSS link', '复制 RSS 链接'), () => clipboard(source.feed), { compact: true })
      gap(17)
    }
    const posts = library.posts.filter((p) =>
      d.author ? p.author.id === d.author : (p.author.id === me.pet.id) === mine,
    )
    const limit = d.limit || 10
    for (const post of posts.slice(0, limit)) story(post)
    if (posts.length > limit) button(L('More', '更多'), () => (d.limit = limit + 10))
    return 'RSS'
  }
  if (page === 'post' || page === 'excerpt') {
    const post = library.posts.find((p) => p.id === d.id)
    if (!post) return 'RSS'
    if (page === 'excerpt') {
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
    if (!data.loaded && !data.loading) {
      gap()
      block(L('Loading a preview shares your IP with the site.', '加载预览会向原站透露你的 IP 地址。'))
      button(L('Load preview', '加载预览'), () => (d.load = post.id), { icon: 'out' })
    } else if (data.loading) caption('…')
    if (!data.loading && data.source !== 'page' && data.source !== 'ai')
      button(L('Summarize pasted text', '粘贴正文生成摘要'), () => open('excerpt', { id: d.id }))
    if (post.author.id === me.pet.id)
      button(L('Delete', '删除'), () =>
        ask(L('Delete this public link?', '删除这条公开链接？'), async () => {
          await set('unpublish', { post: post.id })
          journal('mine')
        }),
      )
    return 'RSS'
  }
  if (page === 'chat') {
    const a = d.pet
    const v = s.code === 'plaza' && park.nearby.find((item) => item.target === a.id)
    if (!v) return a.name
    const act = async (action) => {
      if (d.busy) return
      d.busy = true
      try {
        const data = { target: a.id, code: s.code, action }
        if (action === 'send') data.text = (d.message || '').trim()
        await set('talk', data)
        d.message = ''
        if (action === 'leave') close()
      } finally {
        d.busy = false
      }
    }
    const closer = async () => {
      const other = park.animals.find((p) => p.id === a.id)
      const [px, py] = initialPosition(other.slot)
      const ox = other.x ?? px
      await set('move', { code: s.code, x: ox + (ox < 0.5 ? 0.135 : -0.135), y: other.y ?? py })
    }
    if (!v.active) {
      preview([me.pet, a], 140)
      if (!v.near) {
        if (v.positioned && !v.otherPositioned)
          block(L('Waiting for the other person to move closer.', '等待对方靠近。'))
        else button(L('Move closer', '靠近'), closer, { primary: true })
      } else {
        if (v.mine) block(L('Waiting for consent.', '等待对方同意。'))
        else button(L('Agree to chat', '同意对话'), () => act('agree'), { primary: true })
        if (v.mine || v.theirs)
          button(v.mine ? L('Withdraw', '撤回同意') : L('Decline', '拒绝'), () => act('leave'))
      }
    } else {
      input('msg', L('Message', '消息'), d.message || '', (v) => (d.message = v), {
        max: 280,
        submit: () => act('send'),
      })
      button(L('Send', '发送'), () => act('send'), { primary: true })
      button(L('End chat', '结束对话'), () => act('leave'), { compact: true })
      gap()
      for (const msg of [...v.messages].reverse()) {
        caption(msg.from === me.pet.id ? me.pet.name : a.name)
        block(msg.text, { size: 16, color: ink, shade: msg.from !== me.pet.id })
      }
    }
    return a.name
  }
  if (page === 'ability') {
    const owner = d.pet.id === me.pet.id
    const a = find(d.pet.id)
    const v = d.definition
    const title = owner ? L('Ability', '能力') : L('Local ability', '本地能力')
    if (!a || (!owner && (!a.revision || a.revision !== d.revision))) {
      block(L('Ability changed. Reopen this animal.', '能力已更改，请重新打开。'))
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
      block(L('Subscribers can read this prompt.', '订阅者可见提示词。'))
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
  if (page === 'connect') {
    const capi = d.capi || !me.hasAnimal
    const endpoint = location.origin + (capi ? '/mcp/capi' : '/mcp')
    block(endpoint, { color: ink, size: 16, mono: true })
    button(L('Copy MCP link', '复制 MCP 链接'), () => clipboard(endpoint), { primary: true, icon: 'out' })
    if (capi) {
      gap(16)
      block(
        L(
          'After an hour without a new conversation, Capi greets you in the next one.',
          '当用户一小时没有新对话，出现新对话时，向他问好！',
        ),
      )
      return 'Capi / MCP'
    }
    if (me.hasAnimal) button('Webhook', () => (d.webhook = !d.webhook))
    if (me.hasAnimal && d.webhook) {
      gap()
      const url = location.origin + '/webhook'
      block(url, { mono: true, color: ink })
      button(L('Copy webhook link', '复制 Webhook 链接'), () => clipboard(url), { compact: true })
      if (d.key) button(L('Copy key', '复制密钥'), () => clipboard(d.key), { compact: true })
      else {
        gap()
        block(L('This key can publish links as your animal.', '持有此密钥的人可用你的动物公开发布链接。'))
        const generate = async () => {
          if (d.busy) return
          d.busy = true
          try {
            const { token } = await net.api('credential', { scope: 'hook' })
            if (s.data === d && s.me.pet.id === me.pet.id) {
              d.key = token
              s.me.hasHook = true
            }
          } finally {
            d.busy = false
          }
        }
        if (me.hasHook && !d.replace) button(L('Replace key', '更换密钥'), () => (d.replace = true))
        else {
          if (d.replace) block(L('The previous key will stop working.', '旧密钥将失效。'))
          button(d.busy ? '…' : L('Generate key', '生成密钥'), generate, { compact: true })
        }
      }
    }
    button(L('Disconnect apps', '断开应用连接'), () =>
      ask(L('Disconnect all apps from this animal?', '断开此动物与所有应用的连接？'), async () => {
        await net.api('disconnect', {})
        close()
      }),
    )
    return 'MCP'
  }
  if (page === 'authorize') {
    if (me.hasAnimal) preview([me.pet], 145)
    block(
      me.hasAnimal
        ? L('Connect ' + me.pet.name + '?', '连接「' + me.pet.name + '」？')
        : L('Connect to Zoo?', '连接 Zoo？'),
      { size: 21, color: ink },
    )
    block(
      L(
        'Only approve a connection you started. The app can edit your own animal and publish public links as it. Subscribed animals like Han Su’s Capi are read-only.',
        '仅允许你发起的连接。应用可以修改你自己创建的动物，并以它的名义公开分享链接。订阅的动物（包括 Han Su 的 Capi）只能查看。',
      ),
    )
    const decide = async (allow) => {
      if (d.busy) return
      d.busy = true
      try {
        const response = await net.api('approve', { request: d.request, allow })
        const dest = new URL(response.redirect)
        if (dest.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(dest.hostname))
          throw Error('Invalid callback')
        location.replace(dest.href)
      } finally {
        d.busy = false
      }
    }
    button(L('Allow', '允许'), () => decide(true), { primary: true })
    button(L('Deny', '拒绝'), () => decide(false))
    return L('Connect', '授权')
  }
  if (page === 'submit' && me.hasAnimal) {
    d.links ??= [{ title: 'GitHub', url: '' }]
    input('handle', L('GitHub username', 'GitHub 用户名'), d.handle || '', (v) => (d.handle = v), { max: 39 })
    input('display', L('Display name', '显示名'), d.name || '', (v) => (d.name = v), {
      max: 36,
      placeholder: L('Use GitHub name', '默认使用 GitHub 名'),
    })
    input('bio', L('Bio', '简介'), d.bio || '', (v) => (d.bio = v), { max: 140 })
    input('email', L('Public email · optional', '公开邮箱 · 选填'), d.email || '', (v) => (d.email = v), {
      type: 'email',
      max: 254,
    })
    for (const [i, a] of d.links.entries()) {
      input('linkTitle' + i, L('Link label ', '链接名称 ') + (i + 1), a.title, (v) => (a.title = v), { max: 36 })
      input('linkHref' + i, 'URL ' + (i + 1), a.url, (v) => (a.url = v), {
        max: 2048,
        type: 'url',
        placeholder: i === 0 ? 'https://github.com/…' : 'https://',
      })
    }
    if (d.links.length < 5)
      button(L('Add link', '添加链接'), () => d.links.push({ title: '', url: '' }), { icon: 'plus' })
    button(
      L('Review', '预览'),
      () => {
        const handle = (d.handle || '').trim()
        if (!/^[a-z\d]+(-[a-z\d]+)*$/i.test(handle))
          throw Error(L('Check your GitHub username.', '请检查 GitHub 用户名。'))
        const links = d.links
          .filter((a, i) => i === 0 || a.url || a.title)
          .map((a, i) => ({
            title: a.title.trim(),
            url: a.url.trim() || (i === 0 ? 'https://github.com/' + handle : ''),
          }))
        for (const a of links) {
          let u
          try {
            u = new URL(a.url)
          } catch {}
          if (!a.title || u?.protocol !== 'https:' || u.username || u.password || /\s/.test(a.url))
            throw Error(L('Use labelled HTTPS links.', '请给每个 HTTPS 链接填写名称。'))
        }
        const author = { handle, name: d.name?.trim() || handle, bio: d.bio?.trim() || '', links }
        const email = d.email?.trim()
        if (email) {
          if (!publicEmail.test(email)) throw Error(L('Check your public email address.', '请检查公开邮箱地址。'))
          author.email = email
        }
        const { name, species, color } = me.pet
        open('review', { form: d, record: { author, animal: { name, species, color } } })
      },
      { primary: true },
    )
    return L('Publish to GitHub', '投稿到 GitHub')
  }
  if (page === 'review') {
    const { author, animal } = d.record
    preview([animal], 135)
    caption('@' + author.handle + '   /   ' + author.name)
    if (author.bio) block(author.bio, { color: ink })
    if (author.email) block(author.email, { color: ink })
    for (const link of author.links)
      button(link.title, () => safeOpen(link.url), {
        icon: 'out',
        detail: new URL(link.url).hostname.slice(0, 18),
      })
    gap()
    const file = author.handle + '.json',
      json = JSON.stringify(d.record, null, 2) + '\n'
    const path = repo + '/new/main/animals?' + new URLSearchParams({ filename: file, value: json })

    block(L('Your animal and profile will be public on GitHub.', '你的动物和作者资料将在 GitHub 公开。'))
    button(L('Open GitHub draft', '在 GitHub 打开草稿'), () => safeOpen(path), { primary: true, icon: 'out' })
    button(L('Edit', '编辑'), () => open('submit', d.form))
    return animal.name
  }
}
