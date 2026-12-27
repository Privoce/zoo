import { portrait } from './animals.js'
import { isCreatorName, publicEmail, publicLink } from './author.js'
import { readFeed } from './client.js'
import { preview as summarize, previewText } from './preview.js'

const cache = new Map()
let inFlight = 0
const repo = 'https://github.com/Privoce/zoo'

const origin = () => (window.zooPet ? 'https://zoo-mcp-library.vercel.app' : location.origin)
const reserved = (value) => isCreatorName(value.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, ''))
const shape = ({ name, species, color, sketch }) => ({ name, species, color, ...(sketch ? { sketch } : {}) })

// Preserve the file-local IDs, never the namespaced IDs used by the reader.
// An unreadable or incomplete feed must not turn into a draft with empty history.
async function reviewedPosts(id, L) {
  try {
    const response = await fetch('/feed/' + id + '.xml', {
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok || response.headers.get('X-Zoo-Feed') === 'stale') throw Error()
    const xml = await response.text()
    const { posts, ability, animal } = readFeed(xml, id)
    if (!animal || (xml.includes('<zoo:sketch') && !animal.sketch)) throw Error()
    if (posts.length !== (xml.match(/<item(?:\s|>)/g) || []).length) throw Error()
    const prefix = id + '/zoo:' + id + ':'
    const entries = posts.map((post) => {
      const raw = post.id.slice(prefix.length)
      if (!post.id.startsWith(prefix) || !/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(Number(raw)))
        throw Error()
      return {
        id: Number(raw),
        publishedAt: new Date(post.at).toISOString(),
        title: post.title,
        url: post.url,
        category: post.category,
      }
    })
    return { posts: entries, ability, animal }
  } catch {
    throw Error(L('Could not verify existing posts. Try again.', '无法核对已有分享，请重试。'))
  }
}

function newPost(form, posts, L) {
  const url = form.url?.trim() || ''
  const parsed = publicLink(url)
  if (!parsed) throw Error(L('Use a public link without credentials.', '请使用不含凭据的公开链接。'))
  const id = Math.max(0, ...posts.map((p) => p.id)) + 1
  if (posts.length >= 60 || !Number.isSafeInteger(id))
    throw Error(L('Edit the full feed on GitHub.', '请在 GitHub 整理已有分享。'))
  const category = /\.(png|gif|webp|avif|jpe?g)$/i.test(parsed.pathname)
    ? 'image'
    : /\.(mp4|webm|mov)$/i.test(parsed.pathname) ||
        /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|bilibili\.com)$/i.test(parsed.hostname)
      ? 'video'
      : /(^|\.)(news|nytimes|bbc|reuters|theguardian|apnews)\./i.test(parsed.hostname)
        ? 'news'
        : 'web'
  return {
    id,
    publishedAt: new Date().toISOString(),
    title: form.title?.trim() || parsed.host.slice(0, 68),
    url,
    category,
  }
}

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
  preview,
  animalDetail,
  drawPreview,
  sound,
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
  chooseFile,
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
      const hot = hit('who' + a.id, a.name, x, y, l - (a.adopted ? 0 : 94), 82, () =>
        select({ ...a, kind: 'library' }),
      )
      const ready =
        !a.adopted && hit('adopt' + a.id, action + ' ' + a.name, r - 94, y, 94, 82, () => setAdopted(a, true))
      if (y + 82 > top && y < h) {
        const size = slim ? 47 : 53
        const textX = x + (slim ? 60 : 70)
        const max = r - textX - 98
        portrait(p, a, x + size * 0.54, cy, size, s.t, {}, hot ? 0.5 : 0)
        label(a.name, textX, cy - 10, 17, { max, color: hot ? spot : ink, weight: 550 })
        label(a.author.name, textX, cy + 12, 13, { max, color: muted })
        if (a.adopted) {
          const status = L('Adopted', '已领养')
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
    gap(18)
    button(L('Import .js', '导入 .js'), () => chooseFile())
    button(library.gallery ? L('Leave gallery', '退出画廊') : L('p5.js gallery', 'p5.js 画廊'), async () => {
      await net.gallery(!library.gallery)
      if (s.data === d) close()
    })
    return L('Library', '动物库')
  }
  if (page === 'menu') {
    const pet = me.pet
    const actions = [
      {
        title: L('Appearance', '形象'),
        icon: 'edit',
        run: () =>
          open('appearance', { name: pet.name, species: pet.species, sketch: pet.sketch, original: pet }),
      },
      widget
        ? { title: feedTitle(), icon: 'right', run: () => open('journal') }
        : { title: L('Share link', '分享链接'), icon: 'right', run: () => open('publish') },
    ]
    const voice = {
      title: s.sound ? L('Turn sound off', '关闭叫声') : L('Turn sound on', '开启叫声'),
      icon: s.sound ? 'sound' : 'mute',
      run: sound,
    }
    const more = widget
      ? [voice]
      : [
          { title: feedTitle(), run: () => open('journal') },
          { title: L('Ability', '能力'), run: () => ability(pet) },
          voice,
          { title: L('Publish', '发布'), run: () => open('submit') },
          { title: 'MCP', run: () => open('connect') },
          { title: L('Export .js', '导出 .js'), icon: 'save', run: () => net.download() },
        ]
    animalDetail({ ...pet, author: me.sketchAuthor }, actions, more, profileLink(me.sketchAuthor))
    return pet.name
  }
  if (page === 'other') {
    const a = find(d.pet.id) || d.pet
    const actions = []
    const more = []
    const remove = async () => {
      await set('remove', { target: a.id })
      close()
    }
    const exportSketch = { title: L('Export .js', '导出 .js'), icon: 'save', run: () => net.download(a) }
    if (a.kind === 'imported') {
      actions.push({ title: L('Remove', '移除'), icon: 'minus', run: remove })
      if (!widget && a.sketch) more.push(exportSketch)
    } else if (a.listed) {
      if (a.adopted) {
        actions.push(
          { title: L('Remove from Zoo', '取消领养'), icon: 'minus', run: () => setAdopted(a, false) },
          { title: L('Feed', '动态'), icon: 'right', run: () => open('journal', { author: a.id }) },
        )
        if (!widget) {
          more.push({ title: L('Copy feed link', '复制动态链接'), run: () => clipboard(a.feed) })
          if (a.id === 'creator_suhan1996') {
            more.push({ title: 'MCP', run: () => open('connect', { capi: true }) })
          } else {
            more.push({ title: L('Local ability', '本地能力'), run: () => ability(a) })
            if (a.mcp) more.push({ title: L('Copy MCP link', '复制 MCP 链接'), run: () => clipboard(a.mcp) })
          }
        }
      } else {
        actions.push({ title: L('Adopt', '领养'), icon: 'plus', run: () => setAdopted(a, true) })
      }
      if (!widget && a.galleryFile) more.push(exportSketch)
      if (!a.adopted && s.park.animals.some((pet) => pet.id === a.id && pet.kind === 'gallery'))
        more.push({ title: L('Remove preview', '移除预览'), icon: 'minus', run: remove })
    }
    animalDetail(a, actions, more, profileLink(a.author))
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
    if (widget) return feedTitle(post?.author)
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
    const capi = d.capi
    const base = d.chatgpt ? 'https://zoo-mcp-library.vercel.app' : origin()
    const endpoint = base + (capi ? '/mcp/capi' : '/mcp')
    const fit = (l * 15) / ui.width(endpoint, 15, 450, true)
    const display = fit < 12 ? base + '\n' + endpoint.slice(base.length) : endpoint
    block(display, { color: ink, size: Math.max(12, Math.min(15, Math.floor(fit))), mono: true })
    if (!d.chatgpt)
      button(L('Copy MCP link', '复制 MCP 链接'), () => clipboard(endpoint), { primary: true, icon: 'out' })
    if (capi) {
      gap(16)
      block(
        L(
          'After an hour without a new conversation, Capybara greets you in the next one.',
          '当用户一小时没有新对话，出现新对话时，向他问好！',
        ),
      )
      return 'Capybara / MCP'
    }
    if (d.chatgpt) {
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
    return 'MCP'
  }
  if (page === 'submit' || page === 'publish') {
    const sharing = page === 'publish'
    const profile = (handle) =>
      library.animals.find((a) => a.author?.handle.toLowerCase() === handle.toLowerCase())
    const handle = (d.handle || '').trim()
    const existing = profile(handle)
    const founder = existing?.id === 'creator_suhan1996'
    const editProfile = !sharing || (!existing && d.addProfile)
    input(
      'handle',
      L('GitHub username', 'GitHub 用户名'),
      d.handle || '',
      (value) => {
        const previous = (d.handle || '').trim()
        d.handle = value
        if (previous === value.trim()) return
        // Consent and profile data belong to the selected account only.
        d.sharedAbility = undefined
        d.addProfile = false
        const author = !sharing ? profile(value.trim())?.author : undefined
        d.name = author?.name
        d.bio = author?.bio
        d.email = author?.email
        d.links = author?.links?.map((link) => ({ ...link }))
      },
      { max: 39 },
    )
    if (sharing) {
      input('url', 'URL', d.url || '', (v) => (d.url = v), { max: 2048, type: 'url', placeholder: 'https://' })
      input('title', L('Title', '标题'), d.title || '', (v) => (d.title = v), {
        placeholder: L('Optional', '选填'),
      })
      if (handle && !existing && !d.addProfile)
        button(L('Add public profile', '填写公开名片'), () => (d.addProfile = true), { icon: 'plus' })
    }
    if (editProfile) {
      d.links ??= [{ title: 'GitHub', url: '' }]
      input('display', L('Display name', '显示名'), d.name || '', (v) => (d.name = v), {
        max: 36,
        placeholder: L('Use GitHub name', '默认使用 GitHub 名'),
      })
      input('bio', L('Bio', '简介'), d.bio || '', (v) => (d.bio = v), { max: 140 })
      input('email', L('Public email · optional', '公开邮箱 · 选填'), d.email || '', (v) => (d.email = v), {
        type: 'email',
        max: 254,
      })
      for (const [i, link] of d.links.entries()) {
        input('linkTitle' + i, L('Link label ', '链接名称 ') + (i + 1), link.title, (v) => (link.title = v), {
          max: 36,
        })
        input('linkHref' + i, 'URL ' + (i + 1), link.url, (v) => (link.url = v), {
          max: 2048,
          type: 'url',
          placeholder: i === 0 ? 'https://github.com/…' : 'https://',
        })
      }
      if (d.links.length < 5)
        button(L('Add link', '添加链接'), () => d.links.push({ title: '', url: '' }), { icon: 'plus' })
    }
    if (!sharing && handle && !founder && me.ability)
      button(
        L('Include local ability', '公开本地能力'),
        () => {
          const { trigger, prompt, line } = me.ability
          d.sharedAbility = d.sharedAbility ? undefined : { trigger, prompt, line }
        },
        { detail: d.sharedAbility ? L('Yes', '是') : L('No', '否') },
      )
    const review = async () => {
      if (d.busy) return
      if (
        !/^[a-z\d]+(?:-[a-z\d]+)*$/i.test(handle) ||
        handle.length > 39 ||
        (existing && existing.author.handle !== handle) ||
        (reserved(handle) && existing?.id !== 'creator_suhan1996')
      )
        throw Error(L('Check your GitHub username.', '请检查 GitHub 用户名。'))
      let author = existing?.author
      if (existing && (!Array.isArray(author.links) || typeof author.bio !== 'string'))
        throw Error(L('Profile unavailable.', '暂时无法读取名片。'))
      if (!sharing || !existing) {
        const links = (editProfile ? d.links : [{ title: 'GitHub', url: '' }])
          .filter((a) => a.url.trim() || a.title.trim())
          .map((a, i) => ({
            title: a.title.trim(),
            url: a.url.trim() || (i === 0 ? 'https://github.com/' + handle : ''),
          }))
        for (const a of links) {
          if (!a.title || publicLink(a.url)?.protocol !== 'https:')
            throw Error(L('Use a public HTTPS link with a label.', '请填写公开的 HTTPS 链接和名称。'))
        }
        const fields = editProfile ? d : {}
        author = { handle, name: fields.name?.trim() || handle, bio: fields.bio?.trim() || '', links }
        if (!founder && reserved(author.name)) throw Error(L('Use your own name.', '请使用自己的署名。'))
        const email = fields.email?.trim()
        if (email) {
          if (!publicEmail.test(email)) throw Error(L('Check your public email address.', '请检查公开邮箱地址。'))
          author.email = email
        }
      }
      d.busy = true
      try {
        const history = existing ? await reviewedPosts(existing.id, L) : { posts: [] }
        if (s.data !== d || d.handle?.trim() !== handle) return
        const posts = history.posts
        // Adding a link must preserve the last published drawing, even if
        // the owner is working on a different sketch in this browser.
        const animal = shape(existing && (sharing || founder) ? history.animal : me.pet)
        if (!founder && reserved(animal.name))
          throw Error(L('Choose your own animal name.', '请使用自己的动物名。'))
        // Preserve the reviewed public ability unless its owner explicitly replaces it.
        const skill = founder ? undefined : (!sharing && d.sharedAbility) || history.ability
        if (skill && (!skill.prompt.trim() || !skill.line.trim()))
          throw Error(L('Complete the ability prompt and default line.', '请填好能力提示词和默认台词。'))
        const added = sharing ? newPost(d, posts, L) : null
        if (added) posts.unshift(added)
        const record = {
          author,
          animal,
          ...(posts.length ? { posts } : {}),
          ...(skill ? { ability: skill } : {}),
        }
        const json = JSON.stringify(record, null, 2) + '\n'
        if (/zoo_(web|mcp|hook)_\S+/.test(json)) throw Error(L('Remove private keys.', '请移除密钥。'))
        const filename = handle + '.json'
        let path = repo + '/edit/main/animals/' + filename
        let paste = !!existing
        if (!existing) {
          const create = repo + '/new/main/animals?'
          const draft = create + new URLSearchParams({ filename, value: json })
          paste = draft.length > 2048
          path = paste ? create + 'filename=' + filename : draft
        }
        open('review', { form: d, record, added, existing: !!existing, path, paste, json })
      } finally {
        d.busy = false
      }
    }
    button(d.busy ? '…' : L('Review', '预览'), review, { primary: true })
    return sharing ? L('Share link', '分享链接') : L('Publish to GitHub', '投稿到 GitHub')
  }
  if (page === 'review') {
    const { author, animal, ability: skill } = d.record
    preview([animal], 135)
    caption('@' + author.handle + '   /   ' + author.name)
    if (animal.sketch)
      block(L('The p5 sketch code will be public on GitHub.', 'p5 作品的源代码将在 GitHub 公开。'), {
        color: ink,
      })
    if (skill) {
      const triggers = {
        arrival: L('Open Zoo', '打开 Zoo'),
        idle: L('After 1 h', '间隔一小时'),
        post: L('New post', '新动态'),
      }
      caption(L('Trigger', '触发条件'))
      block(triggers[skill.trigger], { color: ink })
      caption(L('Prompt', '提示词'))
      block(skill.prompt, { color: ink })
      caption(L('Default line', '默认台词'))
      block(skill.line, { color: ink })
    }
    if (d.added) {
      block(d.added.title, { color: ink })
      block(d.added.url)
    }
    if (!d.added || !d.existing) {
      if (author.bio) block(author.bio, { color: ink })
      if (author.email) block(author.email, { color: ink })
      for (const link of author.links)
        button(link.title, () => safeOpen(link.url), {
          icon: 'out',
          detail: new URL(link.url).hostname.slice(0, 18),
        })
    }
    gap()
    if (d.paste) {
      block(
        L('Paste the JSON on GitHub and review the public changes.', '将 JSON 粘贴到 GitHub，核对将公开的改动。'),
      )
      button(L('Copy JSON', '复制 JSON'), () => clipboard(d.json))
    } else block(L('This draft will be public on GitHub.', '提交后内容将在 GitHub 公开。'))
    button(L('Open GitHub draft', '在 GitHub 打开草稿'), () => safeOpen(d.path), { primary: true, icon: 'out' })
    button(L('Edit', '编辑'), () => open(d.added ? 'publish' : 'submit', d.form))
    return animal.name
  }
}
