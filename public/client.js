import { species } from './animals.js'

// A sketch is an envelope. Read just the data header, never execute or upload its JavaScript.
async function readAnimals(file) {
  if (!file || file.size > 128 * 1024) throw new Error('请选择不超过 128 KB 的 Zoo 文件。')
  const first = (await file.slice(0, 2048).text()).split(/\r?\n/, 1)[0]
  const prefix = '// ZOO/1 '
  if (!first.startsWith(prefix)) throw new Error('只接受由 Zoo 导出的 sketch.js。')
  let pets
  try {
    pets = JSON.parse(first.slice(prefix.length))
  } catch {
    throw new Error('无法识别 Zoo 造型数据。')
  }
  function valid(p) {
    return (
      p &&
      Object.keys(p).length === 4 &&
      typeof p.name === 'string' &&
      /^[\p{L}\p{M}\p{N} _·-]{1,12}$/u.test(p.name) &&
      p.name.trim() &&
      typeof p.species === 'string' &&
      Object.hasOwn(species, p.species) &&
      typeof p.color === 'string' &&
      /^#[0-9a-fA-F]{6}$/.test(p.color) &&
      Number.isInteger(p.level) &&
      p.level >= 1 &&
      p.level <= 9999
    )
  }
  if (!Array.isArray(pets) || pets.length < 1 || pets.length > 2 || !pets.every(valid))
    throw new Error('无法识别 Zoo 造型数据。')
  return pets
}

export function client({ change, notify, invited }) {
  let token,
    snapshot,
    timer,
    libraryAt = 0
  let online = false,
    seen = null,
    version = 0,
    loading = false

  async function request(path, options = {}) {
    const headers = token && path !== 'session' ? { Authorization: 'Bearer ' + token } : {}
    if (options.body !== undefined) headers['Content-Type'] = 'application/json'
    const res = await fetch('/api/' + path, { mode: 'same-origin', redirect: 'error', headers, ...options })
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      throw Object.assign(new Error(body?.error || '请求失败，请重试。'), { status: res.status })
    }
    return res
  }
  async function api(path, body) {
    const response = await request(path, {
      method: body === undefined ? 'GET' : 'POST',
      body: JSON.stringify(body),
    })
    return response.json()
  }

  // No event stream. Park snapshots are small; the newsletter has a slower cadence.
  function schedule(delay) {
    clearTimeout(timer)
    if (document.hidden || !snapshot) return
    const chat = snapshot.park.nearby.some((pair) => pair.mine || pair.theirs)
    timer = setTimeout(
      async () => {
        if (loading) return schedule(800)
        try {
          await refresh(false)
        } catch (e) {
          if (online) notify(e.status ? e.message : '无法连接 Zoo，稍后自动重试。')
          online = false
          change({ ...snapshot, online, event: null })
          schedule(15000)
        }
      },
      delay ?? (chat ? 2500 : snapshot.park.nearby.length ? 7000 : 30000),
    )
  }
  async function enter(code, full = true) {
    const id = ++version
    loading = true
    try {
      const pull = full || !snapshot || Date.now() - libraryAt >= 45000
      const [me, park, library] =
        location.protocol === 'https:'
          ? await api('sync?code=' + encodeURIComponent(code) + '&library=' + Number(pull)).then((v) => [
              v.me,
              v.park,
              v.library || snapshot.library,
            ])
          : await Promise.all([
              api('me'),
              api('park?code=' + encodeURIComponent(code)),
              pull ? api('library') : snapshot.library,
            ])
      if (park.mine) {
        const founder = library.animals.find((a) => a.id === 'creator_suhan1996')
        if (founder && !park.animals.some((a) => a.id === founder.id)) {
          let slot = 1
          while (park.animals.some((a) => a.slot === slot)) slot++
          park.animals.push({ ...founder, slot, kind: 'creator', mine: false })
        }
      }
      if (id !== version) return
      if (pull) libraryAt = Date.now()
      const latest = me.inbox[0]
      const event = seen !== null && latest?.id > seen ? latest : null
      seen = Math.max(seen ?? 0, latest?.id ?? 0)
      snapshot = { me, park, code, library, libraryAt }
      online = true
      change({ ...snapshot, online, event })
    } finally {
      if (id === version) {
        loading = false
        schedule()
      }
    }
  }
  async function refresh(full = true) {
    const code = snapshot?.code ?? 'me'
    try {
      await enter(code, full)
    } catch (error) {
      if (error.status !== 404 || code === 'plaza' || code === 'me' || snapshot?.code !== code) throw error
      await enter('me')
      notify('这个园区已关闭或邀请码已更新。')
    }
  }
  async function send(action) {
    const result = await api('push', { ...action, eventId: action.eventId ?? crypto.randomUUID() })
    if (action.type === 'visit') await enter(action.code)
    else if (action.type === 'recall') await enter('me')
    else await refresh()
    return result
  }

  async function download(eventId) {
    const path = 'sketch.js' + (eventId ? '?event=' + encodeURIComponent(eventId) : '')
    const response = await request(path)
    const url = URL.createObjectURL(await response.blob())
    const link = document.createElement('a')
    link.download = 'sketch.js'
    link.href = url
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  async function importFile(file) {
    const result = await api('import', await readAnimals(file))
    await enter('me')
    return result
  }

  function checkInvite() {
    if (!snapshot) return
    const match = /^#visit=([A-Z0-9]{8})$/.exec(location.hash)
    if (match) {
      window.history.replaceState(null, '', location.pathname + location.search)
      invited(match[1])
    }
  }
  async function start(reset = false) {
    ++version
    clearTimeout(timer)
    snapshot = seen = null
    online = loading = false
    token = reset ? null : localStorage.getItem('zooKey')
    if (!token) {
      const account = await api('session', {})
      token = account.token
      localStorage.setItem('zooKey', token)
      localStorage.removeItem('zooRead')
    }
    await refresh()
    checkInvite()
  }

  window.addEventListener('hashchange', checkInvite)
  document.addEventListener('visibilitychange', () => {
    libraryAt = 0
    schedule(80)
  })
  window.addEventListener('online', () => schedule(80))
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) schedule(80)
  })
  return { start, refresh, enter, send, api, download, importFile }
}
