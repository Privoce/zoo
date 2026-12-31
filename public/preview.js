// Only inline raster previews can be painted. No external images or embeds.
export const imageLimit = 96 * 1024
export function isPostImage(value) {
  if (typeof value !== 'string' || value.length > (imageLimit * 4) / 3 + 24) return false
  const match = /^data:image\/(jpeg|webp|png);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(value)
  if (!match || match[2].length % 4 || match[2].length < 16) return false
  const head = atob(match[2].slice(0, 16))
  if (match[1] === 'jpeg') return head.startsWith('\xff\xd8\xff')
  if (match[1] === 'png') return head.startsWith('\x89PNG\r\n\x1a\n')
  return head.startsWith('RIFF') && head.slice(8) === 'WEBP'
}

// Derive the card from the supplied public metadata. Never fetch a link or its media.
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

export function preview(post, { language = 'en' } = {}) {
  let url
  try {
    url = new URL(post.url)
    url.hash = ''
  } catch {}
  return local(post, url, language === 'zh')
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
    // Keep the local excerpt if optional inference fails.
  } finally {
    clearTimeout(timer)
  }
}

// Keep the fallback extractive:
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
  const result = preview(post, { language })
  const summary = await bounded((signal) => summarize(lines.join('\n'), language, signal))
  return {
    ...result,
    summary: summary || selectSentences([...new Set(lines)], result.title),
    source: summary ? 'ai' : 'excerpt',
  }
}
