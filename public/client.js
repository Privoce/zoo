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
  if (!Array.isArray(pets) || pets.length !== 1 || !pets.every(valid)) throw new Error('无法识别 Zoo 造型数据。')
  return pets
}

export function client({ change, notify }) {
  let token,
    snapshot,
    timer,
    libraryAt = 0
  let online = false,
    lastPresence = 0,
    switching = false,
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
        if (loading || switching) return schedule(800)
        try {
          if (snapshot.code === 'plaza' && Date.now() - lastPresence >= 60000) {
            await api('space', { joined: true })
            lastPresence = Date.now()
          }
          await refresh(false)
        } catch (e) {
          if (online) notify(e.status ? e.message : '无法连接 Zoo，稍后自动重试。')
          online = false
          schedule(15000)
        }
      },
      delay ?? (chat ? 2500 : snapshot.code === 'plaza' ? 6000 : 45000),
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
      if (id !== version) return
      if (pull) libraryAt = Date.now()
      if (code === 'plaza' && !park.joined) return await enter('me')
      snapshot = { me, park, code, library }
      online = true
      change(snapshot)
    } finally {
      if (id === version) {
        loading = false
        schedule()
      }
    }
  }
  function refresh(full = true) {
    return enter(snapshot?.code ?? 'me', full)
  }
  async function space(joined) {
    if (switching) return
    switching = true
    clearTimeout(timer)
    try {
      await api('space', { joined })
      lastPresence = Date.now()
      await enter(joined ? 'plaza' : 'me')
    } finally {
      switching = false
      schedule()
    }
  }
  async function download() {
    const response = await request('sketch.js')
    const url = URL.createObjectURL(await response.blob())
    const link = document.createElement('a')
    link.download = 'sketch.js'
    link.href = url
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  async function importFile(file) {
    await api('import', await readAnimals(file))
    if (snapshot.code === 'plaza') await space(false)
    else await refresh()
  }

  async function start(reset = false) {
    ++version
    clearTimeout(timer)
    snapshot = null
    online = loading = false
    token = reset ? null : localStorage.getItem('zooKey')
    if (!token) {
      const account = await api('session', {})
      token = account.token
      localStorage.setItem('zooKey', token)
    }
    await refresh()
  }

  document.addEventListener('visibilitychange', () => {
    libraryAt = 0
    schedule(80)
  })
  window.addEventListener('online', () => schedule(80))
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) schedule(80)
  })
  return { start, refresh, space, api, download, importFile }
}
