import { z } from 'zod'
import { initialPosition } from '../public/positions.js'

const lifetime = 10 * 60 * 1000
const target = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/)
const text = z
  .string()
  .trim()
  .min(1)
  .max(280)
  .regex(/^[^\p{Cc}\p{Cs}\p{Bidi_Control}]*$/u)
  .regex(/[\p{L}\p{N}\p{P}\p{S}]/u)
const action = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('agree'), target }),
  z.strictObject({ action: z.literal('leave'), target }),
  z.strictObject({ action: z.literal('send'), target, text }),
])

// Animation, collision avoidance and default placement must never grant access.
function location(a, b) {
  const positioned = a.x != null && a.y != null
  const otherPositioned = b.x != null && b.y != null
  const [x, y] = positioned ? [a.x, a.y] : initialPosition(a.slot)
  const [u, v] = otherPositioned ? [b.x, b.y] : initialPosition(b.slot)
  const distance = Math.hypot(x - u, y - v)
  const near = positioned && otherPositioned && distance <= 0.18 + Number.EPSILON
  return { positioned, otherPositioned, distance, near }
}

export function createNearby({ db, one, all, run, clock, blocked, check, parse, hosted }) {
  // Local chat is memory-only. Serverless invocations share short-lived rows
  // in the private snapshot. No chat text enters the public feed.
  db.exec(`
    PRAGMA temp_store=MEMORY;
    PRAGMA secure_delete=ON;
    CREATE ${hosted ? '' : 'TEMP'} TABLE IF NOT EXISTS space_chats (
      a TEXT, b TEXT, a_ok INTEGER DEFAULT 0, b_ok INTEGER DEFAULT 0,
      expires INTEGER, messages TEXT DEFAULT '[]', PRIMARY KEY(a,b)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS ${hosted ? 'main' : 'temp'}.space_expiry ON space_chats(expires);
    CREATE TEMP TRIGGER end_space_chat AFTER DELETE ON main.space_members BEGIN
      DELETE FROM space_chats WHERE a=OLD.id OR b=OLD.id;
    END;
    CREATE TEMP TRIGGER end_blocked_chat AFTER INSERT ON main.blocks BEGIN
      DELETE FROM space_chats WHERE (a=NEW.owner AND b=NEW.other) OR (a=NEW.other AND b=NEW.owner);
    END;
  `)

  const roster = (now) => all('SELECT id,x,y,slot FROM space_members WHERE expires>? ORDER BY slot', now)
  function prune(id) {
    const now = clock()
    run('DELETE FROM space_chats WHERE expires<=?', now)
    const people = new Map(roster(now).map((p) => [p.id, p]))
    for (const { a, b } of all('SELECT a,b FROM space_chats WHERE a=? OR b=?', id, id)) {
      if (!people.has(a) || !people.has(b) || blocked(a, b) || !location(people.get(a), people.get(b)).near)
        run('DELETE FROM space_chats WHERE a=? AND b=?', a, b)
    }
  }

  function state(me, other, pos, row) {
    const mine = !!row && !!(me === row.a ? row.a_ok : row.b_ok)
    const theirs = !!row && !!(me === row.a ? row.b_ok : row.a_ok)
    const active = pos.near && mine && theirs
    return { target: other, ...pos, mine, theirs, active, messages: active ? JSON.parse(row.messages) : [] }
  }

  function list(id) {
    const now = clock()
    run('DELETE FROM space_chats WHERE expires<=?', now)
    const people = roster(now)
    const me = people.find((p) => p.id === id)
    if (!me) return []
    const pairs = all('SELECT * FROM space_chats WHERE (a=? OR b=?) AND expires>?', id, id, now)
    return people
      .filter((p) => p.id !== id && !blocked(id, p.id))
      .map((p) => {
        const pos = location(me, p)
        const row = pos.near && pairs.find((r) => r.a === p.id || r.b === p.id)
        return state(id, p.id, pos, row)
      })
  }

  // Called inside the game's write transaction. Permissions are checked from
  // SQLite at action time, independently of any earlier list response.
  function act(id, body) {
    const input = parse(action, body)
    const other = input.target
    const now = clock()
    const people = roster(now)
    const me = people.find((p) => p.id === id)
    const them = people.find((p) => p.id === other)
    check(me && them && id !== other && !blocked(id, other), '请选择同一园区里的其他真人动物。', 403)
    const pos = location(me, them)
    const [a, b] = id < other ? [id, other] : [other, id]
    if (input.action === 'leave') {
      run('DELETE FROM space_chats WHERE a=? AND b=?', a, b)
      return state(id, other, pos)
    }
    check(pos.near, '请两只动物都移动到彼此身边。', 403)
    run('DELETE FROM space_chats WHERE expires<=?', now)
    const key = [a, b]
    const read = () => one('SELECT * FROM space_chats WHERE a=? AND b=? AND expires>?', ...key, now)
    if (input.action === 'agree') {
      run('INSERT OR IGNORE INTO space_chats(a,b,expires) VALUES(?,?,?)', ...key, now + lifetime)
      const side = id === a ? 'a_ok' : 'b_ok'
      run(`UPDATE space_chats SET ${side}=1 WHERE a=? AND b=?`, ...key)
    } else {
      const row = read()
      check(row?.a_ok && row.b_ok, '需要双方同意后才能聊天。', 403)
      const messages = JSON.parse(row.messages).slice(-39)
      messages.push({ from: id, text: input.text, at: now })
      run('UPDATE space_chats SET messages=? WHERE a=? AND b=?', JSON.stringify(messages), ...key)
    }
    return state(id, other, pos, read())
  }
  return { list, act, prune }
}
