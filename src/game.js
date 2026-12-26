import { randomBytes, createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { createLibrary } from './library.js'
import { createNearby } from './nearby.js'
import { species } from '../public/animals.js'
import { edition as sketch } from '../public/edition.js'
export { sketch }

const day = 86_400_000
const cap = 6
const key = () => randomBytes(24).toString('base64url')
const code = () => randomBytes(4).toString('hex').toUpperCase()
const digest = (s) => createHash('sha256').update(s).digest('hex')
const name = z
  .string()
  .trim()
  .min(1)
  .max(12)
  .regex(/^[\p{L}\p{M}\p{N} _·-]+$/u)
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const look = z.strictObject({ name, color, species: z.enum(Object.keys(species)) })
const card = look.extend({ level: z.number().int().min(1).max(9999) })
const address = z.string().regex(/^(plaza|[A-Z0-9]{8})$/)
const eventId = z
  .string()
  .regex(/^[A-Za-z0-9_.:-]{1,80}$/)
  .optional()
const target = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/)
const actions = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('feed'),
    tokens: z.number().int().min(0).max(10_000_000).optional(),
    eventId,
  }),
  z.strictObject({ type: z.literal('visit'), code: address, eventId }),
  z.strictObject({ type: z.literal('recall'), eventId }),
  z.strictObject({ type: z.literal('wave'), target, eventId }),
  z.strictObject({ type: z.literal('gift'), target, eventId }),
  z.strictObject({
    type: z.literal('share'),
    target,
    eventId,
    url: z.string().trim().max(2048),
    title: z
      .string()
      .trim()
      .max(68)
      .regex(/^[^\p{Cc}\p{Cf}]*$/u)
      .optional(),
    category: z.enum(['web', 'video', 'news']).optional(),
  }),
])
const demos = [
  ['cat', '芋圆'],
  ['rabbit', 'Momo'],
  ['flamingo', '桃桃'],
  ['frog', '阿噗'],
  ['penguin', 'Kiki'],
].map(([s, n]) => ({ id: 'demo_' + s, species: s, name: n, color: species[s][1], kind: 'demo', level: 1, xp: 0 }))

export class GameError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}
function check(ok, message, status = 400) {
  if (!ok) throw new GameError(message, status)
}
function parse(schema, value) {
  const out = schema.safeParse(value)
  check(out.success, '参数不正确，请检查字段、长度与格式。')
  return out.data
}
function linkInfo(input) {
  let url
  try {
    url = new URL(input.url)
  } catch {
    throw new GameError('请输入完整的 http 或 https 网页地址。')
  }
  check(
    /^https?:$/.test(url.protocol) &&
      !url.username &&
      !url.password &&
      !/[\p{Cc}\p{Cf}\\]/u.test(input.url) &&
      url.href.length <= 2048,
    '只可分享不含登录凭据的 HTTP(S) 网页。',
  )
  const video = /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|bilibili\.com|b23\.tv|tiktok\.com|douyin\.com)$/i.test(
    url.hostname,
  )
  const news = /(^|\.)(news|nytimes|bbc|reuters|theguardian|apnews)\./i.test(url.hostname)
  return {
    url: url.href,
    domain: url.host,
    category: input.category || (video ? 'video' : news ? 'news' : 'web'),
    title: input.title || url.host,
  }
}
function appearance(p) {
  return { name: p.name, color: p.color, species: p.species, level: p.level }
}
// Update original v0.1 default swatches on read, leaving stored data and edition snapshots intact.
const legacyDefaults = {
  capybara: '#d39361',
  cat: '#9981ff',
  dog: '#ffc361',
  orangutan: '#f46c32',
  flamingo: '#ff83aa',
  deer: '#c8906d',
  rabbit: '#fff9f8',
  fox: '#ff7334',
  frog: '#80d5ac',
  penguin: '#38406b',
  panda: '#fffdf8',
  axolotl: '#ffa6c5',
}
function animal(u) {
  return {
    id: u.id,
    name: u.name,
    species: u.species,
    color: u.color.toLowerCase() === legacyDefaults[u.species] ? species[u.species][1] : u.color,
    xp: u.xp,
    level: Math.min(9999, 1 + Math.floor(u.xp / 6)),
  }
}

export function createGame(
  path,
  base,
  notify = () => {},
  clock = Date.now,
  { hosted = false, creators = [] } = {},
) {
  const db = new DatabaseSync(path)
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, secret TEXT UNIQUE, mcp TEXT UNIQUE, hook TEXT UNIQUE, invite TEXT UNIQUE,
      name TEXT, species TEXT, color TEXT, xp INTEGER DEFAULT 0, earned INTEGER DEFAULT 0,
      stamp INTEGER DEFAULT 0, open INTEGER DEFAULT 1, x REAL, y REAL);
    CREATE TABLE IF NOT EXISTS visits (
      pet TEXT REFERENCES users(id), room TEXT, until INTEGER, slot INTEGER, x REAL, y REAL,
      PRIMARY KEY(pet,room));
    CREATE INDEX IF NOT EXISTS space ON visits(room,until);
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, at INTEGER, actor TEXT, recipient TEXT, message TEXT,
      extra TEXT, hideA INTEGER DEFAULT 0, hideB INTEGER DEFAULT 0);
    CREATE INDEX IF NOT EXISTS sent ON events(actor,id);
    CREATE INDEX IF NOT EXISTS received ON events(recipient,id);
    CREATE TABLE IF NOT EXISTS seen (actor TEXT, ref TEXT, hash TEXT, result TEXT, at INTEGER,
      PRIMARY KEY(actor,ref));
    CREATE TABLE IF NOT EXISTS friends (id TEXT PRIMARY KEY, room TEXT, data TEXT);
    CREATE TABLE IF NOT EXISTS delivery (owner TEXT PRIMARY KEY, audience TEXT);
    CREATE TABLE IF NOT EXISTS blocks (owner TEXT, other TEXT, PRIMARY KEY(owner,other));`)
  const one = (sql, ...args) => db.prepare(sql).get(...args)
  const all = (sql, ...args) => db.prepare(sql).all(...args)
  const run = (sql, ...args) => db.prepare(sql).run(...args)
  const user = (id) => one('SELECT * FROM users WHERE id=?', id)
  const rooms = (id) => [
    id,
    ...all('SELECT room FROM visits WHERE pet=? AND until>?', id, clock()).map((x) => x.room),
  ]
  const audience = (id) => one('SELECT audience FROM delivery WHERE owner=?', id)?.audience || 'park'
  const blocked = (a, b) =>
    one('SELECT 1 FROM blocks WHERE (owner=? AND other=?) OR (owner=? AND other=?)', a, b, b, a)
  const log = (type, a, b, message, data = {}) =>
    run(
      'INSERT INTO events(type,at,actor,recipient,message,extra) VALUES(?,?,?,?,?,?)',
      type,
      clock(),
      a,
      b,
      message,
      JSON.stringify(data),
    )
  function transact(work) {
    const changed = new Set()
    db.exec('BEGIN IMMEDIATE')
    let value
    try {
      run('DELETE FROM seen WHERE at<?', clock() - 7 * day)
      run('DELETE FROM visits WHERE until<=?', clock())
      run('DELETE FROM events WHERE at<?', clock() - 30 * day)
      value = work((...ids) => ids.forEach((id) => changed.add(id)))
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    if (changed.size) notify(changed)
    return value
  }
  function visit(id, room) {
    const taken = all('SELECT slot FROM visits WHERE room=? AND pet<>? AND until>?', room, id, clock()).map(
      (x) => x.slot,
    )
    check(taken.length < (room === 'plaza' ? 24 : 11), '园区满了，过一会儿再来吧。', 409)
    let slot = room === 'plaza' ? 0 : 1
    while (taken.includes(slot)) slot++
    run(
      'INSERT INTO visits(pet,room,until,slot) VALUES(?,?,?,?) ON CONFLICT(pet,room) DO UPDATE SET until=excluded.until',
      id,
      room,
      clock() + day,
      slot,
    )
  }
  function register(joinPlaza = true) {
    return transact((touch) => {
      const id = 'a_' + randomBytes(9).toString('base64url'),
        token = 'zoo_web_' + key()
      const count = one('SELECT COUNT(*) AS n FROM users').n
      const names = ['栗子', '汤圆', '蓝莓', '麻薯', '小满', '南瓜', '橘子', '饼干', '布丁', '泡芙']
      const s = ['capybara', 'dog', 'deer', 'axolotl', 'penguin', 'panda', 'fox'][count % 7]
      run(
        'INSERT INTO users(id,secret,invite,name,species,color) VALUES(?,?,?,?,?,?)',
        id,
        digest(token),
        code(),
        names[count % 10],
        s,
        species[s][1],
      )
      if (joinPlaza && one("SELECT count(*) n FROM visits WHERE room='plaza'").n < 24) visit(id, 'plaza')
      touch('plaza')
      return { token, id }
    })
  }
  function authenticate(token, scope) {
    const hash = digest(token)
    const row =
      scope === 'mcp'
        ? one('SELECT id FROM users WHERE mcp=?', hash)
        : scope === 'hook'
          ? one('SELECT id FROM users WHERE hook=?', hash)
          : one('SELECT id FROM users WHERE secret=?', hash)
    check(row, '凭据无效或已重置。', 401)
    return row.id
  }
  const cards = creators.map(({ author, animal }) => ({
    ...animal,
    author,
    id: 'creator_' + author.handle,
    kind: 'creator',
    level: 1,
    xp: 0,
  }))
  const shared = {
    db,
    base,
    one,
    all,
    run,
    user,
    clock,
    animal,
    blocked,
    rooms,
    demos: [...demos, ...cards],
    linkInfo,
    check,
    parse,
    transact,
    key,
    digest,
    hosted,
  }
  const library = createLibrary(shared)
  const proximity = createNearby(shared)
  function forUser(id) {
    const me = () => user(id)
    const here = (room) => rooms(id).includes(room)
    function resolve(key = 'me') {
      if (key === 'me') return id
      if (key === 'plaza') return key
      const row = one('SELECT id,open FROM users WHERE invite=?', parse(address, key))
      check(row && (row.id === id || (row.open && !blocked(id, row.id))), '邀请码无效或园区已关闭。', 404)
      return row.id
    }
    function inbox() {
      return all(
        `SELECT * FROM events WHERE at>? AND ((actor=? AND hideA=0) OR (recipient=? AND hideB=0))
        ORDER BY id DESC LIMIT 80`,
        clock() - 30 * day,
        id,
        id,
      ).map((e) => ({
        id: e.id,
        type: e.type,
        at: e.at,
        from: e.actor,
        target: e.recipient,
        message: e.message,
        ...JSON.parse(e.extra),
      }))
    }
    function status() {
      const u = me()
      const collected = new Set(all('SELECT id FROM friends WHERE room=?', id).map((r) => r.id))
      return {
        pet: animal(u),
        today: { earned: u.stamp === Math.floor(clock() / day) ? u.earned : 0, limit: cap },
        open: !!u.open,
        receive: audience(id),
        inviteCode: u.invite,
        homeUrl: base + '/#visit=' + u.invite,
        publicUrl: base + '/',
        inbox: inbox().map((e) => (e.gift ? { ...e, collected: collected.has('g_' + e.id) } : e)),
        away: rooms(id).length - 1,
        hasMcp: !!u.mcp,
        hasHook: !!u.hook,
        blocked: all('SELECT other FROM blocks WHERE owner=?', id).map(({ other }) => animal(user(other))),
      }
    }
    function park({ code = 'me' } = {}) {
      const room = resolve(code),
        plaza = room === 'plaza',
        owner = plaza ? null : user(room)
      const animals = all(
        `SELECT u.id,u.name,u.species,u.color,u.xp,v.slot,v.x,v.y,v.until
        FROM visits v JOIN users u ON v.pet=u.id WHERE v.room=? AND v.until>? ORDER BY v.slot`,
        room,
        clock(),
      )
        .filter((u) => !blocked(id, u.id))
        .map((u) => ({
          ...animal(u),
          mine: u.id === id,
          kind: 'visitor',
          slot: u.slot,
          x: u.x,
          y: u.y,
          until: u.until,
        }))
      if (plaza) {
        const slots = new Set(animals.map((a) => a.slot))
        for (let i = 0; i < demos.length; i++)
          if (!slots.has(i + 1)) animals.push({ ...demos[i], slot: i + 1, mine: false })
      } else {
        // The owner's permanent presence has no expiry.
        animals.unshift({
          ...animal(owner),
          mine: room === id,
          slot: 0,
          kind: 'resident',
          x: owner.x,
          y: owner.y,
        })
        let slot = 1
        if (room === id) {
          for (const pet of library.adopt(id)) {
            if (animals.some((a) => a.id === pet.id)) continue
            while (animals.some((a) => a.slot === slot)) slot++
            animals.push({ ...pet, kind: 'adopted', mine: false, slot: slot++, xp: 0 })
          }
        }
        for (const item of all('SELECT * FROM friends WHERE room=?', room)) {
          while (animals.some((a) => a.slot === slot)) slot++
          animals.push({
            ...JSON.parse(item.data),
            id: item.id,
            kind: 'souvenir',
            mine: false,
            slot: slot++,
            xp: 0,
          })
        }
      }
      return {
        name: plaza ? '公共广场' : owner.name + '的园区',
        mine: room === id,
        joined: here(room),
        animals,
        events:
          room === id
            ? inbox()
                .filter((e) => e.type === 'visit' && e.target === id)
                .slice(0, 12)
            : [],
      }
    }
    function push(raw) {
      const a = parse(actions, raw)
      return transact((touch) => {
        const u = me(),
          now = clock(),
          stamp = Math.floor(now / day)
        const hash = digest(JSON.stringify(a))
        if (a.eventId) {
          const replay = one('SELECT * FROM seen WHERE actor=? AND ref=?', id, a.eventId)
          if (replay) {
            check(replay.hash === hash, '该事件编号已用于其他内容。', 409)
            return { ...JSON.parse(replay.result), duplicate: true }
          }
        }
        let message,
          gained,
          duet = false
        if (a.type === 'gift' || a.type === 'share' || a.type === 'wave') touch(id)
        else touch(...rooms(id))
        if (a.type === 'feed') {
          const earned = u.stamp === stamp ? u.earned : 0
          gained = Math.min(cap - earned, a.tokens >= 10000 ? 3 : a.tokens >= 1000 ? 2 : 1)
          run('UPDATE users SET xp=xp+?,earned=?,stamp=? WHERE id=?', gained, earned + gained, stamp, id)
          message = gained ? u.name + ' 吃了一口，成长 +' + gained : '今天吃饱啦，明天再来。'
          if (gained) log('feed', id, id, message)
        } else if (a.type === 'visit') {
          const room = resolve(a.code)
          check(room !== id, '这是你自己的园区。')
          check(here(room) || rooms(id).length < 10, '访问中的园区太多了，请先召回动物。')
          const already = here(room)
          visit(id, room)
          message = u.name + ' 来到了' + (room === 'plaza' ? '公共广场' : user(room).name + '的园区')
          if (!already) log('visit', id, room, message)
          touch(room)
        } else if (a.type === 'recall') {
          run('DELETE FROM visits WHERE pet=?', id)
          message = u.name + ' 已回家，所有在外的投影都已撤回'
          log('recall', id, id, message)
        } else {
          const bot = demos.find((x) => x.id === a.target),
            other = bot || user(a.target)
          const coLocated =
            other &&
            (bot
              ? here('plaza') && park({ code: 'plaza' }).animals.some((x) => x.id === bot.id)
              : rooms(other.id).some(here))
          check(coLocated && other.id !== id && !blocked(id, a.target), '只能选择同一园区里的其他动物。', 403)
          if (a.type === 'share' || a.type === 'gift') {
            const mode = audience(other.id)
            const mutual =
              mode === 'mutual' &&
              one(
                "SELECT 1 FROM events WHERE type='duet' AND at>? AND ((actor=? AND recipient=?) OR (actor=? AND recipient=?))",
                now - 30 * day,
                id,
                other.id,
                other.id,
                id,
              )
            check(mode === 'park' || mutual, '对方暂不接收你的分享。', 403)
          }
          const prior = one(
            'SELECT at FROM events WHERE actor=? AND recipient=? AND type=? ORDER BY id DESC LIMIT 1',
            id,
            other.id,
            a.type,
          )
          check(!prior || now - prior.at >= 2500, '刚刚已经送达，等一会儿再试。', 429)
          if (a.type === 'gift') {
            check(!bot, '示例动物无法收藏文件，请选择真实访客。')
            message = u.name + ' 送给 ' + other.name + ' 一只 p5 纪念动物'
            log('gift', id, other.id, message, { gift: appearance(animal(u)) })
          } else if (a.type === 'share') {
            const link = linkInfo(a)
            // Older integrations can still leave a private link, but never bypass chat consent.
            check(
              bot ||
                rooms(id).some((room) =>
                  proximity.list(id, room).some((pair) => pair.target === other.id && pair.active),
                ),
              '私发链接前需要双方靠近并同意对话。',
              403,
            )
            const label = { video: '视频', news: '新闻', web: '网页' }[link.category]
            message = u.name + ' 给 ' + other.name + ' 分享了' + label + (bot ? '（示例动物，仅自己可见）' : '')
            log('share', id, other.id, message, { link })
          } else {
            message = u.name + ' 向 ' + other.name + ' 挥了挥手'
            log('wave', id, other.id, message)
            const replied =
              bot ||
              one(
                "SELECT 1 FROM events WHERE type='wave' AND actor=? AND recipient=? AND at>?",
                other.id,
                id,
                now - day,
              )
            if (replied) {
              const pair = [appearance(animal(u)), appearance(bot || animal(other))]
              message = u.name + ' 和 ' + other.name + ' 互相挥手，留下了一张合照' + (bot ? '（示例）' : '')
              log('duet', id, other.id, message, { pair })
              duet = true
            }
          }
          touch(other.id)
        }
        if (a.type === 'visit' || a.type === 'recall') proximity.prune(id)
        const result = { message, gained, duet }
        if (a.eventId) run('INSERT INTO seen VALUES(?,?,?,?,?)', id, a.eventId, hash, JSON.stringify(result), now)
        return result
      })
    }
    return {
      ...library.forUser(id),
      nearby({ code = 'me' } = {}) {
        return proximity.list(id, resolve(code))
      },
      talk({ code = 'me', ...body } = {}) {
        return transact(() => proximity.act(id, resolve(code), body))
      },
      me: status,
      park,
      push,
      resolve,
      updatePet(input) {
        const patch = parse(look.partial(), input)
        check(Object.keys(patch).length, '请至少修改一个字段。')
        return transact((touch) => {
          const p = { ...me(), ...patch }
          if (patch.species && !patch.color && patch.species !== me().species) p.color = species[p.species][1]
          run('UPDATE users SET name=?,species=?,color=? WHERE id=?', p.name, p.species, p.color, id)
          touch(...rooms(id))
          return animal(me())
        })
      },
      openHome(input) {
        const { open } = parse(z.strictObject({ open: z.boolean() }), input)
        return transact((touch) => {
          run('UPDATE users SET open=? WHERE id=?', +open, id)
          if (!open) run('DELETE FROM visits WHERE room=?', id)
          proximity.prune(id)
          touch(id)
          return { open }
        })
      },
      rotateInvite() {
        return transact((touch) => {
          run('UPDATE users SET invite=? WHERE id=?', code(), id)
          run('DELETE FROM visits WHERE room=?', id)
          touch(id)
          proximity.prune(id)
          return { inviteCode: me().invite }
        })
      },
      credential(input) {
        const { scope } = parse(z.strictObject({ scope: z.enum(['mcp', 'hook']) }), input)
        const token = 'zoo_' + scope + '_' + key()
        run('UPDATE users SET ' + scope + '=? WHERE id=?', digest(token), id)
        return { token }
      },
      sketch(event) {
        if (!event) return sketch([animal(me())])
        const item = inbox().find((e) => e.id === Number(event) && (e.type === 'duet' || e.type === 'gift'))
        check(item, '未找到可导出的作品。', 404)
        return sketch(item.pair || [item.gift])
      },
      collect(input) {
        const { event } = parse(z.strictObject({ event: z.number().int().positive() }), input)
        return transact((touch) => {
          const e = inbox().find((item) => item.id === event && item.target === id && item.type === 'gift')
          check(e, '没有收到这份礼物。', 404)
          check(!one('SELECT 1 FROM friends WHERE id=?', 'g_' + e.id), '已经收藏过啦。', 409)
          check(
            one('SELECT count(*) n FROM friends WHERE room=?', id).n < 6,
            '最多保留六只纪念动物，请先移除一些。',
          )
          run('INSERT INTO friends VALUES(?,?,?)', 'g_' + e.id, id, JSON.stringify(e.gift))
          touch(id)
          return { message: '纪念动物已来到你的园区' }
        })
      },
      importPet(input) {
        const data = parse(z.array(card).min(1).max(2), input)
        return transact((touch) => {
          check(
            one('SELECT count(*) n FROM friends WHERE room=?', id).n + data.length <= 6,
            '最多保留六只纪念动物，请先移除一些。',
          )
          for (const pet of data) run('INSERT INTO friends VALUES(?,?,?)', 's_' + key(), id, JSON.stringify(pet))
          touch(id)
          return { message: '纪念动物已来到你的园区' }
        })
      },
      removePet({ target: other } = {}) {
        return transact((touch) => {
          run('DELETE FROM friends WHERE id=? AND room=?', parse(target, other), id)
          touch(id)
          return { message: '纪念动物已移除' }
        })
      },
      hide({ event } = {}) {
        run('UPDATE events SET hideA=1 WHERE actor=? AND id=?', id, parse(z.number().int(), event))
        run('UPDATE events SET hideB=1 WHERE recipient=? AND id=?', id, event)
        notify(new Set([id]))
        return { message: '已从自己的足迹移除' }
      },
      block(input) {
        const { target: other, blocked: value } = parse(z.strictObject({ target, blocked: z.boolean() }), input)
        check(other !== id && user(other), '请选择其他用户。')
        return transact((touch) => {
          if (value) {
            library.removePair(id, other)
            run('INSERT OR IGNORE INTO blocks VALUES(?,?)', id, other)
            run('DELETE FROM visits WHERE (pet=? AND room=?) OR (pet=? AND room=?)', id, other, other, id)
          } else run('DELETE FROM blocks WHERE owner=? AND other=?', id, other)
          proximity.prune(id)
          touch(id, other)
          return { message: value ? '已屏蔽，彼此不再可见' : '已解除屏蔽' }
        })
      },
      receive(input) {
        const { mode } = parse(z.strictObject({ mode: z.enum(['park', 'mutual', 'off']) }), input)
        run('INSERT OR REPLACE INTO delivery VALUES(?,?)', id, mode)
        notify(new Set([id]))
        return { mode }
      },
      move(input) {
        const { code, x, y } = parse(
          z.strictObject({
            code: z.union([address, z.literal('me')]),
            x: z.number().min(0.04).max(0.96),
            y: z.number().min(0.06).max(0.94),
          }),
          input,
        )
        const room = resolve(code)
        check(here(room), '请先进入这个园区。', 403)
        if (id === room) run('UPDATE users SET x=?,y=? WHERE id=?', x, y, id)
        else run('UPDATE visits SET x=?,y=? WHERE pet=? AND room=?', x, y, id, room)
        proximity.prune(id)
        notify(new Set([room]))
        return { x, y }
      },
    }
  }
  return {
    db,
    register,
    authenticate,
    forUser,
    catalog: library.catalog,
    feed: library.feed,
    close: () => db.close(),
  }
}
