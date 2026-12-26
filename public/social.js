import { portrait } from './animals.js'
import { mailHref, profileURL, publicEmail } from './author.js'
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
        if (data.source !== 'excerpt') Object.assign(data, value)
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
  m,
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
}) {
  const { page, data: d, me, park, library } = s
  const { ink, muted, spot, line, wash, paper } = theme
  const { label, box, point, rule, glyph } = ui
  const find = (id) => library.animals.find((a) => a.id === id)
  const self = find(me.pet.id)
  const others = library.animals.filter((a) => a.id !== me.pet.id)
  const pair = (id) => park.nearby.find((a) => a.target === id)
  const profile = (pet) => select(park.animals.find((a) => a.id === pet.id) || { ...pet, kind: 'library' })
  const publish = () => open('publish')
  const journal = () => open('journal')
  const here = (pet) => park.animals.some((a) => a.id === pet.id)
  const talk = (pet) => open('chat', { pet, message: '' })
  const stamp = (ts) =>
    new Date(ts).toLocaleDateString(s.language === 'zh' ? 'zh-CN' : 'en-US', { day: 'numeric', month: 'short' })
  const modeName = (a) =>
    a.mode === 'adopt'
      ? L('Adopted', '已领养')
      : a.mode === 'follow'
        ? L('Following', '已订阅')
        : a.author
          ? '@' + a.author.handle
          : a.listed
            ? L('Public', '公开')
            : L('In this space', '同园')
  const safeOpen = (url) => window.open(url, '_blank', 'noopener,noreferrer')
  const localPreviews = 'zoo:preview:' + me.pet.id
  const auto = localStorage.getItem(localPreviews) === 'yes'
  function directoryRow(a, detail, fn) {
    const y = getY()
    const hot = hit('who' + a.id, a.name, x, y, l, 72, fn)
    if (y + 72 > top && y < h) {
      portrait(c, a, x + 25, y + 36, 42, s.t, 0, 0, 0, 0, 0)
      label(a.name, x + 63, y + 26, 17, { max: l - 100, color: hot ? spot : ink })
      label(detail, x + 63, y + 49, 12, { max: l - 100, color: muted })
      glyph('right', r - 10, y + 36, 18, hot ? spot : ink)
      rule(x, y + 72, r, y + 72, line, 0.75)
    }
    gap(72)
  }
  function authorLinks(a) {
    const author = a.author
    if (!author) return
    caption('@' + author.handle + '   /   ' + author.name)
    if (author.bio) block(author.bio, { color: ink, size: 16 })
    if (author.email)
      button(author.email, () => location.assign(mailHref(author.email)), { icon: 'out', compact: true })
    for (const link of author.links)
      button(link.title, () => safeOpen(link.url), {
        icon: 'out',
        compact: true,
        detail: new URL(link.url).hostname.slice(0, 21),
      })
    button(L('Open profile', '打开作者主页'), () => safeOpen(profileURL(author)), { icon: 'out', compact: true })
    button(L('Copy profile link', '复制作者主页'), () => clipboard(profileURL(author)), { compact: true })
    gap(16)
  }
  function remoteLabel(data) {
    if (data.loading) return L('Reading…', '正在读取…')
    return {
      link: data.loaded
        ? L('Link only · site unavailable', '仅链接信息 · 网站不可读')
        : L('Link details', '链接信息'),
      ai: L('On-device summary', '设备端摘要'),
      excerpt: L('Excerpt · local', '粘贴摘录 · 本地'),
      page: L('Page summary', '网页摘要'),
      media: L('Media preview', '媒体预览'),
    }[data.source]
  }
  function story(post, detail = false) {
    const a = post.author
    const y = getY()
    const data = card(post, s.language, auto || d.load === post.id)
    const tint = a.color
    portrait(c, a, x + 18, y + 21, 30, s.t, 0, 0, 0, 0, 0)
    label(a.name, x + 47, y + 14, 15, { max: l - 165, weight: 600 })
    label(post.domain, x + 47, y + 33, 12, { max: l - 135, color: muted })
    label(a.author ? '@' + a.author.handle : stamp(post.at), r, y + 17, 11, {
      mono: true,
      max: 104,
      align: 'right',
      color: muted,
    })
    gap(56)
    const ry = getY(),
      height = detail ? Math.min(185, l * 0.48) : Math.min(145, l * 0.38)
    if (data.image) {
      c.drawImage(data.image, x, ry, l, height)
    } else {
      box(x, ry, l, height, wash)
      c.save()
      c.beginPath()
      c.rect(x, ry, l, height)
      c.clip()
      const cx = x + l * 0.76,
        cy = ry + height * 0.51
      c.translate(cx, cy)
      c.rotate(-0.24)
      for (let i = 0; i < 17; i++) {
        const v = i / 16
        c.globalAlpha = 0.27 + 0.64 * v
        c.strokeStyle = tint
        c.lineWidth = 1.4
        c.beginPath()
        c.ellipse(
          l * 0.17 * (v - 0.5),
          0,
          l * (0.08 + v * 0.105),
          height * (0.56 + 0.22 * Math.cos(v * 3 + s.t * 0.28)),
          0,
          0,
          Math.PI * 2,
        )
        c.stroke()
      }
      c.restore()
      label(data.kind.toUpperCase(), x + 17, ry + 24, 12, { mono: true })
      const symbol = data.kind === 'video' ? '▶' : data.kind === 'image' ? '▧' : data.kind === 'news' ? 'Aa' : '↗'
      label(symbol, x + 16, ry + height - 34, 36, { weight: 600 })
    }
    gap(height + 15)
    block(data.title, { color: ink, size: detail ? 22 : 19 })
    if (data.summary) block(data.summary, { size: 14 })
    const yy = getY()
    const over =
      !detail && hit('p' + post.id, data.title, x, y, l, yy - y + 34, () => open('post', { id: post.id }))
    label(remoteLabel(data), x, yy + 9, 11, { mono: true, color: over ? spot : muted, max: l - 39 })
    if (!detail) glyph('right', r - 10, yy + 9, 17, over ? spot : ink)
    gap(34)
    rule(x, getY(), r, getY(), line, 0.7)
    gap(15)
    return data
  }
  if (page === 'library') {
    const tab = d.tab || 'all'
    group(
      [
        ['all', L('Directory', '目录')],
        ['follow', L('Following', '已订阅')],
        ['adopt', L('Adopted', '已领养')],
      ],
      tab,
      (v) => {
        d.tab = v
        s.scroll = 0
      },
    )
    const visible = others.filter(
      (a) => tab === 'all' || (tab === 'follow' ? a.mode !== 'off' : a.mode === 'adopt'),
    )
    caption(L('ANIMALS', '动物') + '   /   ' + String(visible.length).padStart(2, '0'))
    for (const a of visible) directoryRow(a, titleFor(a) + '   /   ' + modeName(a), () => profile(a))
    if (!visible.length) block(L('Choose an animal from the directory first.', '先在目录里选择一只动物。'))
    gap(20)
    button(L('Publish to GitHub', '投稿到 GitHub'), () => open('submit'), { icon: 'out' })
    button(L('My RSS', '我的 RSS'), () => open('myfeed'))
    button(L('Connect Codex', '连接 Codex'), () => open('connect'))
    button(L('Refresh', '刷新'), () => net.refresh())
    gap()
    block(
      L(
        'Subscribe to read public links. Adopt to keep a read-only animal in your space. Its creator controls how it looks.',
        '订阅可读公开动态。领养后，动物会留在你的园区，只有原作者能改变它的形象。',
      ),
    )
    return L('Library', '动物库')
  }
  if (page === 'other') {
    const resident = park.animals.find((v) => v.id === d.pet.id)
    const a = find(d.pet.id) || resident || d.pet
    const real = pair(a.id),
      print = d.pet.kind === 'souvenir'
    const followed = a.mode && a.mode !== 'off'
    caption(titleFor(a) + '   /   ' + (resident ? status(resident) : modeName(a)))
    preview([a], slim ? 133 : 156)
    if (print) {
      block(L('Collected p5 edition.', '独立收藏的 p5 作品。'))
      if (park.mine)
        button(L('Remove edition', '移除纪念版'), async () => {
          await set('remove', { target: a.id })
          close()
        })
      return a.name
    }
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
      if (!followed) button(L('Subscribe', '订阅'), () => subscribe('follow'), { primary: true, icon: 'plus' })
      else
        button(L('Local ability', '本地能力'), () => ability(a), {
          detail: local.enabled(a) ? L('ON', '已启用') : L('OFF', '未启用'),
          primary: true,
        })
      if (a.id !== 'creator_suhan1996')
        button(
          a.mode === 'adopt' ? L('Keep subscription only', '仅保留订阅') : L('Adopt', '领养'),
          () => subscribe(a.mode === 'adopt' ? 'follow' : 'adopt'),
          { compact: true },
        )
    }
    if (real)
      button(L('Talk', '近聊'), () => talk(a), {
        icon: 'wave',
        detail: real.active
          ? L('Active', '对话中')
          : real.theirs
            ? L('Invitation', '邀请中')
            : real.near
              ? L('Nearby', '已靠近')
              : '',
      })
    if (real || resident?.kind === 'demo')
      button(L('Wave', '挥手'), () => action({ type: 'wave', target: a.id }), { icon: 'wave', compact: true })
    if (real) button(L('Gift .js', '赠送 .js'), () => open('gift', { pet: a }), { icon: 'out', compact: true })
    if (a.author) {
      gap(17)
      authorLinks(a)
    }
    if (followed) button(L('View posts', '查看动态'), () => open('journal', { author: a.id }))
    if (a.listed)
      button(L('Copy RSS link', '复制 RSS 链接'), () => clipboard(a.feed), { icon: 'out', compact: true })
    if (a.mcp) button(L('Copy MCP endpoint', '复制 MCP 地址'), () => clipboard(a.mcp), { compact: true })
    button(L('Hear call', '试听叫声'), () => call(a, true), { icon: 'wave', compact: true })
    if (followed) button(L('Unsubscribe', '取消订阅'), () => subscribe('off'))
    if (!a.sample && resident?.kind !== 'demo')
      button(L('Block', '屏蔽'), () =>
        ask(L('End contact with this animal?', '结束与这只动物的联系？'), async () => {
          await set('block', { target: a.id, blocked: true })
          close()
        }),
      )
    if (resident?.kind === 'demo')
      block(L('Demo animal. It waves back automatically.', '示例动物，会自动回应挥手。'))
    return a.name
  }
  if (page === 'myfeed') {
    preview([self], 145)
    caption(L('PERSONAL FEED', '个人订阅源'))
    block(
      self.listed
        ? self.feed
        : L(
            'Your feed is not public yet. Publishing a link also lists your animal and its saved posts.',
            '尚未公开。发布链接时，动物和仍保留的帖子会一起公开。',
          ),
      { mono: self.listed, color: ink },
    )
    if (self.listed) button(L('Copy RSS link', '复制 RSS 链接'), () => clipboard(self.feed), { icon: 'out' })
    button(L('Publish link', '发布链接'), publish, { primary: true })
    button(L('My posts', '我的帖子'), () => open('journal', { tab: 'mine' }))
    button(L('Publish to GitHub', '投稿到 GitHub'), () => open('submit'))
    const warn = self.listed
      ? L(
          'Hide your RSS feed and remove current subscriptions? Saved posts will return if you publish again.',
          '隐藏订阅源并取消现有订阅？下次公开时，未删除的帖子会再次显示。',
        )
      : L('List your appearance and saved links publicly?', '公开你的形象和保留的帖子？')
    button(self.listed ? L('Unlist feed', '下架订阅源') : L('List feed', '公开订阅源'), () =>
      ask(warn, async () => {
        await set('listing', { listed: !self.listed })
        open('myfeed')
      }),
    )
    return L('My RSS', '我的 RSS')
  }
  if (page === 'publish') {
    const send = async () => {
      if (d.busy) return
      if (!d.url) throw Error(L('Paste a full URL first.', '请先填写网址。'))
      d.busy = true
      try {
        await set('publish', {
          url: d.url,
          title: d.title || '',
          ...(d.category ? { category: d.category } : {}),
          eventId: (d.eventId ??= crypto.randomUUID()),
        })
        journal()
      } finally {
        d.busy = false
      }
    }
    caption(self.name + '   /   ' + L('PUBLIC RSS', '公开 RSS'))
    input('url', 'URL', d.url || '', (v) => (d.url = v), { max: 2048, type: 'url', placeholder: 'https://' })
    input('title', L('Title', '标题'), d.title || '', (v) => (d.title = v), {
      placeholder: L('Optional', '可选'),
    })
    group(
      [
        ['', L('Auto', '自动')],
        ['web', L('Web', '网页')],
        ['news', L('News', '新闻')],
        ['image', L('Image', '图片')],
        ['video', L('Video', '视频')],
      ],
      d.category || '',
      (v) => (d.category = v),
    )
    block(
      L(
        'Anyone can read this link. Publishing also lists your animal and any saved posts. Avoid private or signed URLs.',
        '所有人都能读到链接。发布也会公开你的动物和未删除的帖子。请勿分享私人链接或带密钥的网址。',
      ),
    )
    button(d.busy ? '…' : L('Publish link', '发布链接'), send, { primary: true, icon: 'out' })
    return L('Publish', '发布')
  }
  if (page === 'journal') {
    const tab = d.tab || 'all'
    group(
      [
        ['all', L('All', '全部')],
        ['follow', L('Following', '订阅')],
        ['mine', L('Mine', '我的')],
      ],
      tab,
      (v) => {
        d.tab = v
        d.author = null
        d.limit = 10
        s.scroll = 0
      },
    )
    const posts = library.posts.filter((p) =>
      d.author ? p.author.id === d.author : tab === 'all' || (p.author.id === me.pet.id) === (tab === 'mine'),
    )
    const y = getY()
    label(
      String(posts.length).padStart(2, '0') + '   /   ' + new Date(s.libraryAt).toTimeString().slice(0, 5),
      x,
      y + 9,
      12,
      { mono: true, color: muted },
    )
    const hot = hit('refresh', 'Refresh', r - 90, y - 10, 90, 42, async () => {
      await net.refresh()
      notify(L('Up to date', '已更新'))
    })
    label(L('Refresh', '刷新'), r, y + 9, 14, { align: 'right', color: hot ? spot : ink })
    gap(33)
    rule(x, getY(), r, getY(), ink)
    gap(16)
    if (!posts.length) {
      block(L('A reading list from the animals you follow.', '你订阅的动物，会把发现留在这里。'), {
        color: ink,
        size: 22,
      })
      button(L('Browse library', '浏览动物库'), () => open('library'), { primary: true })
      button(L('Publish a link', '发布链接'), publish)
    }
    for (const post of posts.slice(0, d.limit || 10)) story(post)
    if (posts.length > (d.limit || 10))
      button(L('More posts', '更多帖子'), () => (d.limit = (d.limit || 10) + 10))
    button(
      L('Local web previews', '本机网页预览'),
      () => {
        if (auto) {
          localStorage.removeItem(localPreviews)
          return
        }
        ask(
          L(
            'Let this browser request HTTPS previews directly from publishers? Sites may see your IP address. No Zoo credentials are sent.',
            '允许浏览器直接向原站请求 HTTPS 预览？网站可能看到你的 IP 地址。不会发送 Zoo 密钥。',
          ),
          () => {
            localStorage.setItem(localPreviews, 'yes')
            journal()
          },
        )
      },
      { detail: auto ? L('ON', '开') : L('OFF', '关') },
    )
    button(L('My RSS', '我的 RSS'), () => open('myfeed'))
    return d.author ? find(d.author)?.name || 'RSS' : L('Journal', '动态')
  }
  if (page === 'post' || page === 'excerpt') {
    const post = library.posts.find((p) => p.id === d.id)
    if (!post) {
      block(L('This post is no longer available.', '这条帖子已不可用。'))
      button(L('Back', '返回'), journal)
      return 'RSS'
    }
    if (page === 'excerpt') {
      block(
        L(
          'Paste the article or a transcript here. This text stays in this browser, up to 6,000 characters.',
          '粘贴文章或字幕，最多 6000 字符。正文留在本机。',
        ),
      )
      input('text', L('Excerpt', '正文'), d.text || '', (v) => (d.text = v), { max: 6000 })
      button(
        L('Summarize here', '本地摘要'),
        async () => {
          const value = await previewText(post, d.text || '', { language: s.language })
          Object.assign(card(post, s.language), value, { loaded: true })
          open('post', { id: d.id })
        },
        { primary: true },
      )
      return L('Local summary', '本机摘要')
    }
    const data = story(post, true)
    block(post.url, { mono: true, size: 12 })
    button(L('Open link', '打开链接'), () => safeOpen(post.url), { primary: true, icon: 'out' })
    if (!data.loaded)
      button(L('Load preview from site', '从原站加载预览'), () => (d.load = post.id), { icon: 'out' })
    button(L('Summarize pasted text', '粘贴正文生成摘要'), () => open('excerpt', { id: d.id }))
    button(L('Copy link', '复制链接'), () => clipboard(post.url))
    if (post.author.id === me.pet.id)
      button(L('Delete post', '删除帖子'), () =>
        ask(L('Remove this link from the public feed?', '确认从公开订阅源删除？'), async () => {
          await set('unpublish', { post: post.id })
          journal()
        }),
      )
    button(L('Back to journal', '返回动态'), journal, { icon: 'back' })
    return L('Post', '帖子')
  }
  if (page === 'talks') {
    const guests = park.nearby
    block(
      L(
        'Move near each other. Both people must agree before the first message.',
        '先互相靠近，双方同意后才可以发言。',
      ),
      { size: 18, color: ink },
    )
    if (!guests.length)
      block(
        L('No other people here. Invite a friend or join the field.', '还没有其他人。邀请朋友来，或加入广场。'),
      )
    for (const other of guests) {
      const a = park.animals.find((p) => p.id === other.target)
      if (a)
        directoryRow(
          a,
          other.active
            ? L('Continue', '继续对话')
            : other.theirs
              ? L('Wants to talk', '希望和你对话')
              : other.near
                ? L('Nearby', '已靠近')
                : L('Move closer', '互相靠近'),
          () => talk(a),
        )
    }
    gap()
    button(L('Invite', '邀请'), () => open('invite'))
    button(L('Refresh', '刷新'), () => net.refresh())
    return L('Talk', '近聊')
  }
  if (page === 'chat') {
    const a = d.pet,
      v = pair(a.id)
    if (!v) {
      block(L('This animal is no longer in the same space.', '对方不在当前园区。'))
      button(L('Back', '返回'), () => open('talks'))
      return a.name
    }
    const act = async (action) => {
      if (d.busy) return
      d.busy = true
      try {
        const data = { target: a.id, code: s.code, action }
        if (action === 'send') data.text = (d.message || '').trim()
        await set('talk', data)
        d.message = ''
      } finally {
        d.busy = false
      }
    }
    const closer = async () => {
      const other = park.animals.find((p) => p.id === a.id)
      const [px, py] = initialPosition(other.slot)
      const ox = other.x ?? px,
        oy = other.y ?? py
      await set('move', { code: s.code, x: ox + (ox < 0.5 ? 0.135 : -0.135), y: oy })
    }
    if (!v.active) {
      preview([me.pet, a], 140)
      caption(v.near ? L('WITHIN REACH', '已经靠近') : L('BOTH MUST MOVE', '双方都需要移动'))
      if (!v.near) {
        block(
          v.positioned && !v.otherPositioned
            ? L('You moved. Your neighbour also needs to move here.', '你已经移动了，等对方也移过来。')
            : L(
                'Each of you can drag your animal or choose Move closer.',
                '你们都需要拖动自己的动物，或各自点「靠近」。',
              ),
        )
        button(L('Move closer', '靠近'), closer, { primary: true })
      } else {
        block(
          v.mine
            ? L('Waiting for the other person to agree.', '等待对方同意。')
            : v.theirs
              ? L('Your neighbour would like to talk.', '对方想和你聊天。')
              : L('Both of you need to agree.', '双方都要同意才能交谈。'),
        )
        if (!v.mine) button(L('Agree to chat', '同意对话'), () => act('agree'), { primary: true })
        if (v.mine || v.theirs)
          button(v.mine ? L('Withdraw', '撤回同意') : L('Decline', '拒绝'), () => act('leave'))
      }
      button(L('Refresh', '刷新'), () => net.refresh())
      gap()
      block(
        L(
          'Text only. Messages clear when either person leaves, moves away or ends the chat. Consent lasts 10 minutes.',
          '文字近聊。任一方离开、走远或结束对话即清空，首次同意起最多 10 分钟。',
        ),
      )
    } else {
      caption(L('BOTH AGREED   /   PRIVATE', '双方已同意   /   私密'))
      input('msg', L('Message', '消息'), d.message || '', (v) => (d.message = v), {
        max: 280,
        submit: () => act('send'),
      })
      button(L('Send', '发送'), () => act('send'), { primary: true })
      button(L('End chat', '结束对话'), () => act('leave'), { icon: 'cross', compact: true })
      gap()
      for (const msg of [...v.messages].reverse()) {
        caption(
          (msg.from === me.pet.id ? me.pet.name : a.name) +
            '   /   ' +
            new Date(msg.at).toTimeString().slice(0, 5),
        )
        block(msg.text, { size: 16, color: ink, shade: msg.from !== me.pet.id })
      }
    }
    return a.name
  }
  if (page === 'ability') {
    const owner = d.pet.id === me.pet.id
    const a = find(d.pet.id),
      v = d.definition
    const options = [
      ['idle', L('After 1 h', '间隔一小时')],
      ['post', L('New post', '新动态')],
      ['arrival', L('Arrival', '打开园区')],
    ]
    const explanation = {
      idle: L(
        'Greet the reader when a new conversation begins after at least an hour.',
        '距离上次新对话至少一小时，再次开始对话时向读者问好。',
      ),
      post: L('React when the next post is pulled from this animal.', '收到这只动物的新动态时提醒读者。'),
      arrival: L('Say hello when the reader opens Zoo.', '读者打开 Zoo 时打个招呼。'),
    }
    if (!a || (!owner && (!a.revision || a.revision !== d.revision))) {
      block(L('Subscription or ability changed. Open this animal again.', '订阅或能力已变更，请重新打开。'))
      return L('Ability', '能力')
    }
    caption(a.name + '   /   ' + (v.custom ? L('CUSTOM', '自定义') : L('TEMPLATE', '物种模板')))
    if (owner) group(options, v.trigger, (t) => (v.trigger = t))
    block(explanation[v.trigger], { color: ink, size: 16 })
    if (owner) {
      input('prompt', L('Ability prompt', '能力提示词'), v.prompt, (text) => (v.prompt = text), { max: 320 })
      input('line', L('Fallback line', '默认台词'), v.line, (text) => (v.line = text), { max: 80 })
      button(
        L('Save ability', '保存能力'),
        async () => {
          await set('ability', { trigger: v.trigger, prompt: v.prompt, line: v.line })
          close()
          notify(L('Ability saved', '已保存能力'))
        },
        { primary: true },
      )
      button(L('Use species template', '恢复物种模板'), async () => {
        await set('ability', { reset: true })
        await ability(a)
      })
      button(L('Hear call', '试听叫声'), () => call(a, true), { icon: 'wave' })
    } else {
      caption(L('PROMPT', '提示词'))
      block(v.prompt, { shade: true, color: ink, size: 16 })
      caption(L('DEFAULT LINE', '默认台词'))
      block(v.line, { color: ink })
      const on = local.enabled(a)
      button(
        on ? L('Disable here', '在本机停用') : L('Enable on this device', '仅在本机启用'),
        () => local.set(a, v, !on),
        { primary: true },
      )
      if (on) {
        button(L('Try now', '试一下'), () => local.tryNow(a))
        if (s.response?.pet === a.id) {
          block(s.response.text, { color: ink, shade: true })
          caption(s.response.generated ? L('ON-DEVICE AI', '设备端模型') : L('DEFAULT LINE', '默认台词'))
        }
      }
    }
    gap()
    block(
      L(
        'Subscribers can read this prompt. Once enabled, a device model may write one line for the animal. Without a ready model it uses the default line. No access to tools or conversations.',
        '仅作者与站内订阅者可见提示词。授权后由本机已就绪的模型生成一句台词，没有可用模型时使用默认台词。无法操作工具或读取对话。',
      ),
    )
    return L('Ability', '能力')
  }
  if (page === 'connect') {
    const endpoint = location.origin + '/mcp'
    caption(L('CODEX   /   STREAMABLE HTTP', 'CODEX   /   MCP 地址'))
    block(endpoint, { color: ink, size: 16, mono: true, shade: true })
    button(L('Copy MCP link', '复制 MCP 链接'), () => clipboard(endpoint), { primary: true, icon: 'out' })
    gap()
    block(
      L(
        'Paste in Codex → Settings → MCP servers → Add server → Streamable HTTP. Authorize this animal in the browser, then open a new chat.',
        '在 Codex 设置的 MCP 服务器里添加 Streamable HTTP，粘贴上方链接。在浏览器确认动物，然后新建对话。',
      ),
      { size: 16, color: ink },
    )
    block(
      L(
        'You can change your animal’s appearance or publish a public link. Use the same browser profile each time.',
        '你可以改变自己动物的形象，或向所有人公开分享链接。请使用同一个浏览器身份。',
      ),
    )
    button(L('Copy CLI command', '复制终端命令'), () => clipboard('codex mcp add zoo --url ' + endpoint))
    button(L('Manual setup', '手动设置'), () => open('manual', { tab: 'codex' }))
    button(L('Disconnect apps', '断开应用连接'), () =>
      ask(L('Revoke all OAuth connections for this animal?', '撤销这只动物的所有 OAuth 连接？'), async () => {
        await net.api('disconnect', {})
        close()
        notify(L('Disconnected', '已断开'))
      }),
    )
    return L('Connect AI', '连接 AI')
  }
  if (page === 'authorize') {
    preview([me.pet], 145)
    block(
      L('Connect ' + me.pet.name + ' to the app on your computer?', '允许本机应用连接「' + me.pet.name + '」？'),
      { size: 21, color: ink },
    )
    block(
      L(
        'Only approve if you just started a connection in Codex. The app can change the name, species and color, and publish links publicly as this animal. Publishing also lists its saved posts.',
        '只在你刚从 Codex 发起连接时允许。应用能修改这只动物的名字、物种和颜色，还能以它的身份公开发布链接。发布也会公开保留的帖子。',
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
    button(L('Allow two actions', '允许这两项操作'), () => decide(true), { primary: true })
    button(L('Deny', '拒绝'), () => decide(false))
    return L('Connect animal', '授权动物')
  }
  if (page === 'submit') {
    d.links ??= [{ title: 'GitHub', url: '' }]
    caption('GITHUB   /   PRIVOCE/ZOO')
    block(
      L(
        'One public JSON file. Your current animal, byline and links go into a pull request. No credentials or conversations.',
        '一个公开的 JSON 文件，包含当前动物、作者资料和链接。通过 GitHub 提交 PR，不包含密钥或对话。',
      ),
    )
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
      button(L('Add another link', '再加一条链接'), () => d.links.push({ title: '', url: '' }), { icon: 'plus' })
    button(
      L('Review profile', '预览作者主页'),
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
    return L('Author profile', '作者主页')
  }
  if (page === 'review') {
    const { author, animal } = d.record
    preview([{ ...animal, level: 1 }], 135)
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
    const naming = 'animals/' + file
    const path = repo + '/new/main/animals?' + new URLSearchParams({ filename: file, value: json })
    block(
      L(
        'GitHub opens a draft. Submit it there for review. After merge and deployment your profile joins the directory.',
        '在 GitHub 中打开草稿，再提交给作者审核。合并部署后，主页才会加入目录。',
      ),
    )
    button(L('Open GitHub draft', '在 GitHub 打开草稿'), () => safeOpen(path), { primary: true, icon: 'out' })
    button(
      L('Download JSON', '下载 JSON'),
      () => {
        const a = document.createElement('a')
        a.download = file
        a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 10000)
      },
      { icon: 'save' },
    )
    button(L('Edit profile', '编辑主页'), () => open('submit', d.form))
    gap()
    block(naming, { mono: true })
    return animal.name
  }
}
