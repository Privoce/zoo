// Preview untrusted posts in the viewer's browser. Nothing here uses a Zoo credential.
const KiB = 1024
const limits = {
  'text/html': 192 * KiB,
  'text/plain': 192 * KiB,
  'image/jpeg': 3 * 1024 * KiB,
  'image/png': 3 * 1024 * KiB,
  'image/webp': 3 * 1024 * KiB,
  'video/mp4': 6 * 1024 * KiB,
  'video/webm': 6 * 1024 * KiB,
}
const entities = {
  amp: '&',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  lt: '<',
  gt: '>',
  ndash: '–',
  mdash: '—',
  rsquo: '’',
  hellip: '…',
}
function decode(s) {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (raw, key) => {
    if (key[0] !== '#') return entities[key.toLowerCase()] ?? raw
    const cp = Number(key.slice(1).replace(/^x/i, '0x'))
    return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ' '
  })
}
function clean(value, max = 180) {
  const s = String(value ?? '')
    .slice(0, 8192)
    .replace(/[\p{Cc}\p{Cf}<>]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return s.length <= max ? s : s.slice(0, max - 1).trimEnd() + '…'
}
function local(post, url, zh) {
  const domain = url?.host || '—'
  let tail = url?.pathname.split('/').filter(Boolean).at(-1) || ''
  try {
    tail = decodeURIComponent(tail)
  } catch {}
  tail = clean(tail.replace(/\.\w{1,6}$/, '').replace(/[-_]+/g, ' '), 100)
  if (/^(?:index|home|watch|[\da-f]{10,}|[\w]{30,})$/i.test(tail)) tail = ''
  const path = url?.pathname || ''
  const kind = /\.(jpg|jpeg|png|webp|gif|avif)$/i.test(path)
    ? 'image'
    : /\.(mp4|webm|mov)$/i.test(path)
      ? 'video'
      : ['image', 'video', 'news'].includes(post.category)
        ? post.category
        : 'web'
  const supplied = clean(post.title, 100)
  const title = supplied && supplied !== domain && !/^https?:\/\//i.test(supplied) ? supplied : tail || domain
  const types = zh
    ? { image: '图片', news: '新闻', video: '视频', web: '网页' }
    : { image: 'Image', news: 'News', video: 'Video', web: 'Web page' }
  const topic = tail && tail.toLowerCase() !== title.toLowerCase() ? tail : ''
  const summary = clean([types[kind], domain, topic].filter(Boolean).join(' · '))
  return { domain, title, kind, summary, source: 'link' }
}

// No DOMParser or innerHTML: only scan strings. Never instantiate tags, follow <base>,
// or visit scripts, styles, frames, embeds or inline images.
function extract(html) {
  const fields = new Map(),
    paragraphs = []
  const lower = html.replace(/[A-Z]/g, (c) => c.toLowerCase())
  let current = '',
    body = ''
  for (let i = 0; i < html.length;) {
    const left = html.indexOf('<', i)
    if (left < 0) break
    if (current) body += ' ' + html.slice(i, left)
    if (html.startsWith('<!--', left)) {
      const end = html.indexOf('-->', left + 4)
      if (end < 0) break
      i = end + 3
      continue
    }
    let end = left + 1,
      quote = ''
    for (; end < html.length; end++) {
      const ch = html[end]
      if (quote) {
        if (ch === quote) quote = ''
      } else if (ch === '"' || ch === "'") quote = ch
      else if (ch === '>') break
    }
    if (end >= html.length) break
    i = end + 1
    const tag = html.slice(left + 1, end)
    const name = /^\/?[\w-]+/.exec(tag)?.[0].toLowerCase()
    if (
      ['script', 'style', 'noscript', 'iframe', 'svg', 'template', 'textarea', 'nav', 'aside', 'footer'].includes(
        name,
      )
    ) {
      const close = lower.indexOf('</' + name, i)
      if (close < 0) break
      i = close
    } else if (name === 'title' || name === 'p') {
      current = name
      body = ''
    } else if (current && name === '/' + current) {
      const content = clean(decode(body), 1000)
      if (current === 'title' && content) fields.set('title', content)
      if (current === 'p' && content.length >= 30 && paragraphs.length < 10) paragraphs.push(content)
      current = ''
      body = ''
    } else if (name === 'meta') {
      const attrs = Object.create(null)
      for (const match of tag.matchAll(/\b(name|property|content)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi))
        attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4]
      const key = (attrs.property || attrs.name || '').toLowerCase()
      if (key && attrs.content && !fields.has(key)) fields.set(key, decode(attrs.content))
    }
  }
  return {
    title: clean(fields.get('og:title') || fields.get('twitter:title') || fields.get('title'), 100),
    summary: clean(
      fields.get('og:description') ||
        fields.get('description') ||
        fields.get('twitter:description') ||
        paragraphs[0],
    ),
    text: paragraphs.join('\n').slice(0, 4000),
    cover: fields.get('og:image:secure_url') || fields.get('og:image') || fields.get('twitter:image'),
  }
}

function eligible(url) {
  const host = url.hostname
  return (
    url.protocol === 'https:' &&
    !url.username &&
    !url.password &&
    !url.port &&
    url.href.length <= 2048 &&
    host.length <= 253 &&
    /^[a-z\d.-]+\.[a-z][a-z\d-]+$/i.test(host) &&
    !/(^|\.)(localhost|local|localdomain|lan|home|corp|intranet|internal|arpa|invalid|onion|test|example|nip\.io|sslip\.io)$/i.test(
      host,
    ) &&
    ![...url.searchParams.keys()].some((k) =>
      /token|secret|password|signature|api.?key|^key$|^sig$|^auth$/i.test(k),
    )
  )
}

async function read(url, signal, cover = false) {
  const res = await window.fetch(url.href, {
    credentials: 'omit',
    mode: 'cors',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    targetAddressSpace: 'public',
    signal,
  })
  const type = res.headers.get('content-type')?.split(';')[0].trim().toLowerCase() || ''
  const max = limits[type],
    text = type.startsWith('text/')
  if (
    !res.ok ||
    res.redirected ||
    !Object.hasOwn(limits, type) ||
    (cover && !type.startsWith('image/')) ||
    (!text && Number(res.headers.get('content-length')) > max)
  ) {
    res.body?.cancel().catch(() => {})
    return null
  }
  const reader = res.body.getReader(),
    chunks = []
  let size = 0
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read()
      if (done) break
      if (size + value.length > max) {
        if (!text) return null
        chunks.push(value.slice(0, max - size))
        break
      }
      size += value.length
      chunks.push(value)
    }
  } finally {
    reader.cancel().catch(() => {})
  }
  signal.throwIfAborted()
  return new Blob(chunks, { type })
}

// Accept only binary signatures for the exact media formats allowed above.
// Reject mislabeled SVG, XML and playlists before giving anything to a decoder.
async function poster(blob, signal) {
  const b = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
  const header = String.fromCharCode(...b)
  const valid = {
    'image/jpeg': b[0] === 255 && b[1] === 216 && b[2] === 255,
    'image/png': header.startsWith('\x89PNG\r\n\x1a\n'),
    'image/webp': header.startsWith('RIFF') && header.slice(8) === 'WEBP',
    'video/mp4': header.slice(4, 8) === 'ftyp',
    'video/webm': header.startsWith('\x1a\x45\xdf\xa3'),
  }
  signal.throwIfAborted()
  if (!valid[blob.type]) return
  const video = blob.type.startsWith('video/')
  const el = document.createElement(video ? 'video' : 'img')
  const src = URL.createObjectURL(blob)
  try {
    const ready = new Promise((resolve, reject) => {
      el[video ? 'onloadeddata' : 'onload'] = resolve
      el.onerror = reject
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
    if (video) {
      el.muted = true
      el.playsInline = true
      el.preload = 'auto'
    }
    el.src = src
    await ready
    const w = video ? el.videoWidth : el.naturalWidth,
      h = video ? el.videoHeight : el.naturalHeight
    if (!w || !h || w * h > 16000000) return
    const scale = Math.min(1, 640 / w, 480 / h)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    canvas.getContext('2d').drawImage(el, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    el.onload = el.onloadeddata = el.onerror = null
    el.removeAttribute('src')
    if (video) el.load()
    URL.revokeObjectURL(src)
  }
}

async function summarize(text, language, signal) {
  const model = globalThis.window?.Summarizer
  if (!model || text.length < 240) return
  const options = { type: 'tldr', format: 'plain-text', length: 'short', outputLanguage: language }
  if ((await model.availability(options)) !== 'available' || signal.aborted) return
  const session = await model.create({ ...options, signal })
  try {
    signal.throwIfAborted()
    return clean(await session.summarize(clean(text, 6000), { signal }))
  } finally {
    session.destroy()
  }
}

async function enrich(result, url, language, signal) {
  const blob = await read(url, signal)
  if (!blob) return
  if (!blob.type.startsWith('text/')) {
    const image = await poster(blob, signal)
    if (image) {
      const kind = blob.type.split('/')[0]
      if (result.kind !== kind)
        result.summary = local({ category: kind, title: result.title }, url, language === 'zh').summary
      Object.assign(result, { kind, source: 'media', image })
    }
    return
  }
  const raw = await blob.text()
  const page = blob.type === 'text/html' ? extract(raw) : { text: raw.slice(0, 4000), summary: clean(raw) }
  if (page.title) result.title = page.title
  if (page.summary) result.summary = page.summary
  if (page.title || page.summary) result.source = 'page'

  async function loadCover() {
    if (!page.cover) return
    const cover = new URL(page.cover, url)
    cover.hash = ''
    if (cover.origin !== url.origin || cover.href === url.href || !eligible(cover)) return
    const file = await read(cover, signal, true)
    if (file) {
      const image = await poster(file, signal)
      if (image) result.image = image
    }
  }
  async function condense() {
    const summary = await summarize(page.text, language, signal)
    if (summary) Object.assign(result, { source: 'ai', summary })
  }
  await Promise.allSettled([loadCover(), condense()])
}

export async function preview(post, { loadMedia = true, language = 'en' } = {}) {
  let url
  try {
    url = new URL(post.url)
    url.hash = ''
  } catch {}
  const result = local(post, url, language === 'zh')
  if (loadMedia !== true || typeof window === 'undefined' || !url || !eligible(url)) return result
  await bounded((signal) => enrich(result, url, language, signal))
  return { ...result }
}

async function bounded(work) {
  const controller = new AbortController()
  let timer
  // Some optional APIs (notably model.availability) don't accept an AbortSignal.
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => {
      controller.abort()
      resolve()
    }, 4500)
  })
  try {
    return await Promise.race([work(controller.signal), deadline])
  } catch {
    // Offline, CORS, content limits and unsupported formats retain the local card.
  } finally {
    clearTimeout(timer)
  }
}

// An excerpt never goes through the remote fetch path. Keep the fallback extractive:
// prefer terms that occur in multiple sentences or the title, then penalize repetition.
const common = new Set(
  'and are been but can for from have her here his into its more not our she than that the their there they this was were what when which will with you your'.split(
    ' ',
  ),
)
function terms(text) {
  const result = new Set()
  for (const word of text.toLowerCase().match(/[a-z]{3,}|[\p{Script=Han}]{2,}/gu) || []) {
    if (/^[a-z]/.test(word)) {
      if (!common.has(word)) result.add(word.replace(/(?<=\w{4})s$/, ''))
    } else {
      // Adjacent Han pairs remain useful without a dictionary or language service.
      for (let i = 1; i < word.length; i++) result.add(word.slice(i - 1, i + 1))
    }
  }
  return result
}

function selectSentences(lines, title) {
  const headings = terms(title),
    counts = new Map()
  const rows = lines.map((text, position) => {
    const words = terms(text)
    for (const word of words) counts.set(word, (counts.get(word) || 0) + 1)
    return { text, position, words }
  })
  for (const row of rows) {
    let rank = 0
    for (const word of row.words) rank += (headings.has(word) ? 3 : 0) + Math.min(3, counts.get(word) - 1)
    const substance = row.text.length >= (/\p{Script=Han}/u.test(row.text) ? 10 : 25)
    row.score = rank / Math.sqrt(row.words.size || 1) + (substance ? 1 : -1) + (/\d/.test(row.text) ? 0.5 : 0)
  }
  rows.sort((a, b) => b.score - a.score || a.position - b.position)
  const chosen = [],
    seen = new Set()
  let total = 0
  for (const row of rows) {
    if (chosen.length && (row.score < 0 || total + row.text.length + 1 > 180)) continue
    let repeats = 0
    for (const word of row.words) if (seen.has(word)) repeats++
    if (repeats && repeats / row.words.size > 0.72) continue
    chosen.push(row)
    total += row.text.length + 1
    for (const word of row.words) seen.add(word)
    if (chosen.length === 3 || total >= 180) break
  }
  return clean(
    chosen
      .sort((a, b) => a.position - b.position)
      .map((r) => r.text)
      .join(' '),
  )
}

export async function previewText(post, text, { language = 'en' } = {}) {
  const excerpt = String(text ?? '').slice(0, 6000)
  const lines = excerpt
    .split(/\r?\n|(?<=[。！？!?])|(?<=\.)\s+/u)
    .filter((line) => !line.includes('-->'))
    .map((line) =>
      line
        .replace(/^\s*\[?\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?\]?\s*/, '')
        .replace(/^(?:speaker|发言人)\s*\d+[:：]\s*/i, ''),
    )
    .map((line) => clean(line, 6000))
    .filter(
      (line) =>
        line &&
        !/^(?:\[music\]|advertisement|subscribe\b|accept (?:all )?cookies|sign in\b|阅读原文|相关推荐|点击关注|广告$|WEBVTT|\d+$)/i.test(
          line,
        ),
    )
  if (!lines.length) throw Error(language === 'zh' ? '请先粘贴一段正文。' : 'Paste an excerpt first.')
  const result = await preview(post, { loadMedia: false, language })
  const summary = await bounded((signal) => summarize(lines.join('\n'), language, signal))
  return {
    ...result,
    summary: summary || selectSentences([...new Set(lines)], result.title),
    source: summary ? 'ai' : 'excerpt',
  }
}
