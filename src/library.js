import { z } from 'zod'

const person = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/)
const words = (limit) =>
  z
    .string()
    .trim()
    .max(limit)
    .regex(/^[^\p{Cc}\p{Cf}]*$/u)
const publication = z.strictObject({
  url: z.string().trim().max(2048),
  title: words(68).optional(),
  category: z.enum(['web', 'image', 'video', 'news']).optional(),
  eventId: z
    .string()
    .regex(/^[A-Za-z0-9_.:-]{1,80}$/)
    .optional(),
})
const skill = z.strictObject({
  trigger: z.enum(['idle', 'post', 'arrival']),
  prompt: words(320).min(1),
  line: words(80).min(1),
})
export function template(pet) {
  if (['frog', 'cat', 'fox', 'deer'].includes(pet.species))
    return {
      trigger: 'post',
      prompt: '当我的公开动态有更新，提醒订阅者来读。只说一句话。',
      line: '我带来一条新发现。',
    }
  if (['flamingo', 'penguin', 'panda', 'axolotl'].includes(pet.species))
    return {
      trigger: 'arrival',
      prompt: '当订阅者打开 Zoo 时，送上一句安静的问候。',
      line: '今天也来坐一会儿吧。',
    }
  return {
    trigger: 'idle',
    prompt: '当用户一小时没有新对话，出现新对话时，向他问好！',
    line: '好久不见，欢迎回来！',
  }
}
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[ch],
  )
const guid = (author, post) => (typeof post.id === 'string' ? post.id : author.id + ':' + post.id)
export function rss({ author, posts }) {
  const items = posts
    .map(
      (p) =>
        `<item><guid isPermaLink="false">zoo:${escape(guid(author, p))}</guid><title>${escape(p.title)}</title><link>${escape(p.url)}</link><description>${escape(p.domain)}</description><category>${p.category}</category><pubDate>${new Date(p.at).toUTCString()}</pubDate></item>`,
    )
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:zoo="urn:zoo:animal"><channel><title>${escape(author.name)} · Zoo</title><link>${escape(author.feed)}</link><description>Public links from ${escape(author.name)}</description><zoo:animal id="${author.id}" species="${author.species}" color="${author.color}" />
${items}</channel></rss>`
}

function newestFirst(a, b) {
  return b.at - a.at || String(b.id).localeCompare(String(a.id), 'en', { numeric: true })
}

function publicAnimal(pet, base) {
  const { id, name, species, color, author } = pet
  return {
    id,
    ...(author ? { author } : {}),
    name,
    species,
    color,
    feed: base + '/feed/' + id + '.xml',
    json: base + '/feed/' + id + '.json',
    mcp: id === 'creator_suhan1996' ? base + '/mcp/capi' : author ? null : base + '/mcp/' + id,
  }
}

export function creatorFeed(card, base) {
  const author = publicAnimal(card, base)
  // IDs are local to one reviewed file. Namespace them so a combined
  // reader cannot open a different creator's or a SQLite post.
  const posts = (card.posts ?? []).map((item) => ({
    id: card.id + ':' + item.id,
    at: Date.parse(item.publishedAt),
    author,
    url: item.url,
    title: item.title,
    category: item.category,
    domain: new URL(item.url).host,
  }))
  return { author, posts: posts.sort(newestFirst) }
}

// Each tenant owns its own feed. The central reader joins subscriptions at read time,
// so publishing is a single write regardless of the number of subscribers.
export function createLibrary({
  db,
  base,
  one,
  all,
  run,
  user,
  clock,
  animal,
  blocked,
  joined,
  cards,
  hasAnimal,
  requireAnimal,
  founderId,
  linkInfo,
  check,
  parse,
  transact,
  key,
  digest,
}) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS profiles(owner TEXT PRIMARY KEY REFERENCES users(id),listed INTEGER DEFAULT 0,ability TEXT,version INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY AUTOINCREMENT,owner TEXT REFERENCES users(id),at INTEGER,url TEXT,title TEXT,category TEXT,domain TEXT);
 CREATE INDEX IF NOT EXISTS byAuthor ON posts(owner,id DESC);
 CREATE TABLE IF NOT EXISTS follows(reader TEXT REFERENCES users(id),author TEXT,adopt INTEGER,grantId TEXT,PRIMARY KEY(reader,author));
 `)
  const creator = (id) => cards.find((a) => a.id === id)
  // Creator cards come from the deployed files, outside the users table. A
  // retired handle must not break readers' parks or inherit an earlier grant.
  for (const { author } of all("SELECT DISTINCT author FROM follows WHERE author GLOB 'creator_*'")) {
    if (!creator(author)) run('DELETE FROM follows WHERE author=?', author)
  }
  const profile = (id) => one('SELECT * FROM profiles WHERE owner=?', id)
  const follows = (id, target) => one('SELECT * FROM follows WHERE reader=? AND author=?', id, target)
  // Bind consent to both the subscription and the exact ability, even across
  // deployments that change a species template without editing a profile.
  const revision = (sub, p, pet) =>
    digest(JSON.stringify([sub.grantId, p?.version || 0, pet.species, p?.ability || template(pet)]))
  const avatar = (id) => publicAnimal(creator(id) || animal(user(id)), base)
  function feed(id, internal = false) {
    const reviewed = creator(id)
    if (reviewed) return creatorFeed(reviewed, base)
    check(hasAnimal(id) && (profile(id)?.listed || internal), '未找到这份公开订阅源。', 404)
    const author = avatar(id)
    const posts = all(
      'SELECT id,at,url,title,category,domain FROM posts WHERE owner=? ORDER BY id DESC LIMIT 60',
      id,
    )
    return { author, posts: posts.map((item) => ({ ...item, author })) }
  }
  const published = () =>
    all(
      'SELECT p.owner FROM profiles p JOIN authored_animals a ON p.owner=a.owner WHERE p.listed=1 ORDER BY p.rowid DESC',
    ).map((a) => a.owner)
  const available = (id) => !!(creator(id) || hasAnimal(id))
  const followingFounder = (id) => (follows(id, founderId) ? avatar(founderId) : null)
  function adopt(id) {
    return all('SELECT author FROM follows WHERE reader=? AND adopt=1 ORDER BY rowid', id)
      .filter((row) => row.author !== founderId && available(row.author) && !blocked(id, row.author))
      .map((row) => avatar(row.author))
  }
  function removePair(a, b) {
    run('DELETE FROM follows WHERE (reader=? AND author=?) OR (reader=? AND author=?)', a, b, b, a)
  }
  function forUser(id) {
    function visible(target) {
      return (
        !!creator(target) ||
        !!(
          hasAnimal(target) &&
          !blocked(id, target) &&
          (id === target || profile(target)?.listed || follows(id, target) || (joined(id) && joined(target)))
        )
      )
    }
    function library() {
      const subs = all('SELECT * FROM follows WHERE reader=?', id).filter((s) => available(s.author))
      const sources = new Map(subs.map((r) => [r.author, r]))
      const ids = new Set([
        ...(hasAnimal(id) ? [id] : []),
        ...sources.keys(),
        ...published(),
        ...(joined(id) ? all('SELECT id FROM space_members WHERE expires>?', clock()).map((row) => row.id) : []),
        ...cards.map((a) => a.id),
      ])
      const animals = [],
        posts = []
      for (const author of ids) {
        if (blocked(id, author)) continue
        const sub = sources.get(author)
        const p = profile(author)
        const item = {
          ...avatar(author),
          mode: sub ? (sub.adopt ? 'adopt' : 'follow') : 'off',
          listed: !!(creator(author) || p?.listed),
        }
        if (sub) item.revision = revision(sub, p, item)
        animals.push(item)
        if (author === id || (sub && item.listed)) posts.push(...feed(author, true).posts)
      }
      posts.sort(newestFirst)
      return { animals, posts }
    }
    function ability(target = id) {
      target = parse(person, target)
      if (target === id) requireAnimal(id)
      const sub = target === id ? null : follows(id, target)
      check(target === id || (sub && available(target) && !blocked(id, target)), '请先订阅这只动物。', 403)
      const p = profile(target)
      const pet = avatar(target)
      const custom = !!p?.ability
      return {
        custom,
        ...(custom ? JSON.parse(p.ability) : template(pet)),
        ...(sub ? { revision: revision(sub, p, pet) } : {}),
      }
    }
    function setAbility(raw) {
      requireAnimal(id)
      const reset = raw?.reset === true
      if (reset) parse(z.strictObject({ reset: z.literal(true) }), raw)
      const data = reset ? null : JSON.stringify(parse(skill, raw))
      run(
        'INSERT INTO profiles(owner,ability,version) VALUES(?,?,1) ON CONFLICT(owner) DO UPDATE SET ability=excluded.ability,version=version+1',
        id,
        data,
      )
      return ability()
    }
    function subscribe(raw) {
      const { target, mode } = parse(
        z.strictObject({ target: person, mode: z.enum(['off', 'follow', 'adopt']) }),
        raw,
      )
      check(target !== id && visible(target), '请选择其他可见动物。', 403)
      check(target !== founderId || mode !== 'adopt', 'Capi 仅可订阅。', 403)
      if (mode === 'off') run('DELETE FROM follows WHERE reader=? AND author=?', id, target)
      else {
        const old = follows(id, target)
        check(
          old || one("SELECT COUNT(*) AS n FROM follows WHERE reader=? AND author NOT GLOB 'demo_*'", id).n < 100,
          '最多订阅 100 只动物。',
          409,
        )
        if (mode === 'adopt' && !old?.adopt) check(adopt(id).length < 6, '最多领养 6 只动物。', 409)
        run(
          'INSERT INTO follows VALUES(?,?,?,?) ON CONFLICT(reader,author) DO UPDATE SET adopt=excluded.adopt',
          id,
          target,
          +(mode === 'adopt'),
          key(),
        )
      }
      return { target, mode }
    }
    function listing(raw) {
      requireAnimal(id)
      const { listed } = parse(z.strictObject({ listed: z.boolean() }), raw)
      run(
        'INSERT INTO profiles(owner,listed) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET listed=excluded.listed',
        id,
        +listed,
      )
      if (!listed) run('DELETE FROM follows WHERE author=?', id)
      return { listed }
    }
    function publish(raw) {
      requireAnimal(id)
      const input = parse(publication, raw)
      const info = linkInfo(input)
      if (!input.category && /\.(png|gif|webp|avif|jpe?g)$/i.test(new URL(info.url).pathname))
        info.category = 'image'
      if (!input.category && /\.(mp4|webm|mov)$/i.test(new URL(info.url).pathname)) info.category = 'video'
      const hash = digest('publish:' + JSON.stringify(info))
      return transact(() => {
        if (input.eventId) {
          const saved = one('SELECT * FROM seen WHERE actor=? AND ref=?', id, input.eventId)
          if (saved) {
            check(saved.hash === hash, '事件编号已用于其他内容。', 409)
            return { ...JSON.parse(saved.result), duplicate: true }
          }
        }
        const at = clock()
        const row = run(
          'INSERT INTO posts(owner,at,url,title,category,domain) VALUES(?,?,?,?,?,?)',
          id,
          at,
          info.url,
          info.title,
          info.category,
          info.domain,
        )
        listing({ listed: true })
        const result = { id: Number(row.lastInsertRowid), message: '已公开发布' }
        if (input.eventId)
          run('INSERT INTO seen VALUES(?,?,?,?,?)', id, input.eventId, hash, JSON.stringify(result), at)
        return result
      })
    }
    function unpublish(raw) {
      requireAnimal(id)
      const { post } = parse(z.strictObject({ post: z.number().int().positive() }), raw)
      check(run('DELETE FROM posts WHERE id=? AND owner=?', post, id).changes, '未找到你的帖子。', 404)
      return { post }
    }
    return { library, ability, setAbility, subscribe, listing, publish, unpublish }
  }
  return { catalog: () => published().map(avatar), feed, forUser, adopt, followingFounder, removePair }
}
