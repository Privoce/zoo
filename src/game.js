import { randomBytes, createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { createLibrary } from './library.js'
import { isCreatorName } from '../public/author.js'
import { loadCreators } from './creators.js'
import { createNearby } from './nearby.js'
import { species } from '../public/animals.js'
import { edition as sketch } from '../public/edition.js'
export { sketch }

const day = 86_400_000
const key = () => randomBytes(24).toString('base64url')
const digest = (s) => createHash('sha256').update(s).digest('hex')
const name = z
  .string()
  .trim()
  .min(1)
  .max(12)
  .regex(/^[\p{L}\p{M}\p{N} _·-]+$/u)
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const look = z.strictObject({ name, color, species: z.enum(Object.keys(species)) })
const card = look.extend({ level: z.number().int().min(1).max(9999).optional() })
const place = z.enum(['me', 'plaza'])
const target = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/)
const lease = 150_000
const founderId = 'creator_suhan1996'
const founderCard = loadCreators().find((c) => c.author.handle === 'suhan1996') ?? {
  author: { handle: 'suhan1996', name: 'Han Su', links: [] },
  animal: { name: 'Capi', species: 'capybara', color: '#ff5429' },
}
function checkName(name) {
  check(!isCreatorName(name), '请选择自己的动物名字。', 403)
}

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
const animal = ({ id, name, species, color }) => ({ id, name, species, color })

// Previous releases assigned both name and species from a row's insertion order.
// Require an exact match, including one of the two original palettes.
function migrateDefaults(db, followFounder) {
  const names = ['栗子', '汤圆', '蓝莓', '麻薯', '小满', '南瓜', '橘子', '饼干', '布丁', '泡芙']
  const kinds = ['capybara', 'dog', 'deer', 'axolotl', 'penguin', 'panda', 'fox']
  const previous = ['#d39361', '#ffc361', '#c8906d', '#ffa6c5', '#38406b', '#fffdf8', '#ff7334']
  const recent = ['#ff5429', '#eeaa2d', '#a66641', '#ef7bb3', '#23242a', '#c0c2b9', '#fa6c28']
  if (db.prepare("SELECT 1 FROM zoo_migrations WHERE name='capi-reader-v1'").get()) return
  db.exec('BEGIN IMMEDIATE')
  try {
    if (db.prepare("INSERT OR IGNORE INTO zoo_migrations VALUES('capi-reader-v1')").run().changes) {
      const owner = db.prepare('INSERT OR IGNORE INTO authored_animals VALUES(?)')
      const leave = db.prepare('DELETE FROM space_members WHERE id=?')
      for (const row of db.prepare('SELECT rowid,id,name,species,color FROM users').all()) {
        const n = row.rowid - 1,
          i = n % kinds.length
        const original =
          row.name === names[n % names.length] &&
          row.species === kinds[i] &&
          [previous[i], recent[i]].includes(row.color)
        const capi = row.name === 'Capi' && row.species === 'capybara' && row.color === '#ff5429'
        if (row.name && !original && !capi) owner.run(row.id)
        else leave.run(row.id)
        followFounder(row.id)
      }
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function createGame(path, base, _notify, clock = Date.now, { hosted = false, creators = [] } = {}) {
  const db = new DatabaseSync(path)
  // Legacy visits, gifts and event tables, if present, remain untouched. Only
  // an explicit join in this release can create a live shared-space membership.
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, secret TEXT UNIQUE, mcp TEXT UNIQUE, hook TEXT UNIQUE,
      name TEXT, species TEXT, color TEXT, x REAL, y REAL);
    CREATE TABLE IF NOT EXISTS zoo_migrations(name TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS authored_animals(owner TEXT PRIMARY KEY REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS space_members (
      id TEXT PRIMARY KEY REFERENCES users(id), expires INTEGER, slot INTEGER UNIQUE, x REAL, y REAL);
    CREATE TABLE IF NOT EXISTS seen (actor TEXT, ref TEXT, hash TEXT, result TEXT, at INTEGER,
      PRIMARY KEY(actor,ref));
    CREATE TABLE IF NOT EXISTS friends (id TEXT PRIMARY KEY, room TEXT, data TEXT);
    CREATE TABLE IF NOT EXISTS blocks (owner TEXT, other TEXT, PRIMARY KEY(owner,other));`)
  const one = (sql, ...args) => db.prepare(sql).get(...args)
  const all = (sql, ...args) => db.prepare(sql).all(...args)
  const run = (sql, ...args) => db.prepare(sql).run(...args)
  const user = (id) => one('SELECT * FROM users WHERE id=?', id)
  const hasAnimal = (id) => !!one('SELECT 1 FROM authored_animals WHERE owner=?', id)
  const requireAnimal = (id) => check(hasAnimal(id), '请先创建自己的动物。', 403)
  const joined = (id) => !!one('SELECT 1 FROM space_members WHERE id=? AND expires>?', id, clock())
  const blocked = (a, b) =>
    one('SELECT 1 FROM blocks WHERE (owner=? AND other=?) OR (owner=? AND other=?)', a, b, b, a)
  function transact(work) {
    db.exec('BEGIN IMMEDIATE')
    try {
      run('DELETE FROM seen WHERE at<?', clock() - 7 * day)
      run('DELETE FROM space_members WHERE expires<=?', clock())
      const result = work()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  function followFounder(id) {
    run('UPDATE follows SET adopt=0 WHERE reader=? AND author=? AND adopt<>0', id, founderId)
    // Initial migrations may be re-evaluated on read-only serverless requests
    // before the next snapshot write. Keep that one revision stable. Subsequent
    // explicit subscriptions always get new random grants.
    run(
      'INSERT OR IGNORE INTO follows(reader,author,adopt,grantId) VALUES(?,?,0,?)',
      id,
      founderId,
      digest('initial:' + id),
    )
  }
  function register() {
    return transact(() => {
      const id = 'a_' + randomBytes(9).toString('base64url'),
        token = 'zoo_web_' + key()
      run('INSERT INTO users(id,secret) VALUES(?,?)', id, digest(token))
      followFounder(id)
      return { token, id }
    })
  }
  function authenticate(token, scope) {
    const column = { web: 'secret', mcp: 'mcp', hook: 'hook' }[scope]
    check(['secret', 'mcp', 'hook'].includes(column), '凭据无效。', 401)
    const row = one('SELECT id FROM users WHERE ' + column + '=?', digest(token))
    check(row, '凭据无效或已重置。', 401)
    return row.id
  }
  if (!creators.some((c) => c.author.handle === 'suhan1996')) creators = [founderCard, ...creators]
  const cards = creators.map(({ author, animal, posts = [] }) => ({
    ...animal,
    author,
    posts,
    id: 'creator_' + author.handle,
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
    joined,
    hasAnimal,
    requireAnimal,
    founderId,
    cards,
    linkInfo,
    check,
    parse,
    transact,
    key,
    digest,
    hosted,
  }
  const library = createLibrary(shared),
    proximity = createNearby(shared)
  migrateDefaults(db, followFounder)
  function forUser(id) {
    const me = () => user(id)
    function space(raw) {
      const { joined: active } = parse(z.strictObject({ joined: z.boolean() }), raw)
      if (active) requireAnimal(id)
      return transact(() => {
        if (!active) run('DELETE FROM space_members WHERE id=?', id)
        else if (joined(id)) run('UPDATE space_members SET expires=? WHERE id=?', clock() + lease, id)
        else {
          const slots = all('SELECT slot FROM space_members').map((v) => v.slot)
          check(slots.length < 24, '空间已满，请稍后再试。', 409)
          let slot = 0
          while (slots.includes(slot)) slot++
          run('INSERT INTO space_members(id,expires,slot) VALUES(?,?,?)', id, clock() + lease, slot)
        }
        return { joined: active }
      })
    }
    function park({ code = 'me' } = {}) {
      if (parse(place, code) === 'plaza') {
        const active = joined(id)
        const animals = active
          ? all(
              `SELECT u.id,u.name,u.species,u.color,m.slot,m.x,m.y
          FROM space_members m JOIN users u ON u.id=m.id WHERE m.expires>? ORDER BY m.slot`,
              clock(),
            )
              .filter((u) => !blocked(id, u.id))
              .map((u) => ({ ...u, mine: u.id === id, kind: 'visitor' }))
          : []
        return { name: '近聊', mine: false, joined: active, animals }
      }
      const u = me()
      const animals = hasAnimal(id)
        ? [{ ...animal(u), mine: true, slot: 0, kind: 'resident', x: u.x, y: u.y }]
        : []
      const founder = library.followingFounder(id)
      if (founder) animals.push({ ...founder, kind: 'creator', mine: false, slot: animals.length })
      for (const pet of library.adopt(id))
        animals.push({ ...pet, kind: 'adopted', mine: false, slot: animals.length })
      for (const row of all("SELECT id,data FROM friends WHERE room=? AND id GLOB 's_*' ORDER BY rowid", id)) {
        const { name, species, color } = JSON.parse(row.data)
        animals.push({
          id: row.id,
          name,
          species,
          color,
          kind: 'imported',
          mine: false,
          slot: animals.length,
        })
      }
      return { name: hasAnimal(id) ? u.name : '', mine: true, joined: true, animals }
    }
    return {
      ...library.forUser(id),
      me() {
        const u = me(),
          owner = hasAnimal(id)
        return {
          pet: owner ? animal(u) : { id },
          hasAnimal: owner,
          joined: joined(id),
          hasMcp: !!u.mcp,
          hasHook: !!u.hook,
          blocked: all('SELECT other FROM blocks WHERE owner=?', id).map(({ other }) =>
            hasAnimal(other) ? animal(user(other)) : { id: other },
          ),
        }
      },
      park,
      space,
      nearby({ code = 'me' } = {}) {
        return parse(place, code) === 'plaza' ? proximity.list(id) : []
      },
      talk({ code, ...body } = {}) {
        requireAnimal(id)
        check(code === 'plaza', '请先进入近聊。', 403)
        return transact(() => {
          const result = proximity.act(id, body)
          run('UPDATE space_members SET expires=? WHERE id=?', clock() + lease, id)
          return result
        })
      },
      move(input) {
        requireAnimal(id)
        const { code, x, y } = parse(
          z.strictObject({
            code: place,
            x: z.number().min(0.04).max(0.96),
            y: z.number().min(0.06).max(0.94),
          }),
          input,
        )
        if (code === 'me') run('UPDATE users SET x=?,y=? WHERE id=?', x, y, id)
        else
          transact(() => {
            check(joined(id), '请先进入近聊。', 403)
            run('UPDATE space_members SET x=?,y=?,expires=? WHERE id=?', x, y, clock() + lease, id)
            proximity.prune(id)
          })
        return { x, y }
      },
      createAnimal(input) {
        const pet = parse(look, input)
        checkName(pet.name)
        return transact(() => {
          check(!hasAnimal(id), '已经有自己的动物。', 409)
          run('INSERT INTO authored_animals VALUES(?)', id)
          run(
            'UPDATE users SET name=?,species=?,color=?,x=NULL,y=NULL WHERE id=?',
            pet.name,
            pet.species,
            pet.color,
            id,
          )
          return { id, ...pet }
        })
      },
      updatePet(input) {
        requireAnimal(id)
        const patch = parse(look.partial(), input)
        check(Object.keys(patch).length, '请至少修改一个字段。')
        if (patch.name) checkName(patch.name)
        return transact(() => {
          const u = me(),
            p = { ...u, ...patch }
          if (patch.species && !patch.color && patch.species !== u.species) p.color = species[p.species][1]
          run('UPDATE users SET name=?,species=?,color=? WHERE id=?', p.name, p.species, p.color, id)
          return animal(p)
        })
      },
      credential(input) {
        const { scope } = parse(z.strictObject({ scope: z.enum(['mcp', 'hook']) }), input)
        const token = 'zoo_' + scope + '_' + key()
        run('UPDATE users SET ' + scope + '=? WHERE id=?', digest(token), id)
        return { token }
      },
      sketch(target) {
        if (target !== undefined) {
          const founder = library.followingFounder(id)
          check(target === founderId && founder, '请先订阅 Capi。', 403)
          return sketch([{ ...founder, level: 1 }])
        }
        requireAnimal(id)
        return sketch([{ ...animal(me()), level: 1 }])
      },
      importPet(input) {
        const [{ name, species, color }] = parse(z.tuple([card]), input)
        return transact(() => {
          check(
            one("SELECT count(*) n FROM friends WHERE room=? AND id GLOB 's_*'", id).n < 6,
            '最多导入六只动物。',
            409,
          )
          const item = 's_' + key()
          run('INSERT INTO friends VALUES(?,?,?)', item, id, JSON.stringify({ name, species, color }))
          return { id: item }
        })
      },
      removePet(input) {
        const { target: other } = parse(z.strictObject({ target }), input)
        check(
          run("DELETE FROM friends WHERE id=? AND room=? AND id GLOB 's_*'", other, id).changes,
          '未找到这只动物。',
          404,
        )
        return { target: other }
      },
      block(input) {
        const { target: other, blocked: value } = parse(z.strictObject({ target, blocked: z.boolean() }), input)
        check(other !== id && hasAnimal(other), '请选择其他用户。')
        return transact(() => {
          if (value) {
            library.removePair(id, other)
            run('INSERT OR IGNORE INTO blocks VALUES(?,?)', id, other)
          } else run('DELETE FROM blocks WHERE owner=? AND other=?', id, other)
          return { blocked: value }
        })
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
