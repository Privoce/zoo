import { inChatPreview, localDocument, site } from './origins.js'

const interval = 10 * 60 * 1000
const local =
  localDocument() ||
  document.documentElement.hasAttribute('data-kit') ||
  Boolean(document.querySelector('script[src="./mine.js?edit"]'))
const bundled = (window.zooBaseRelease ??= window.zooRelease)
const key = 'zoo:release:v1:' + bundled
const valid = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const integrity = (value) => typeof value === 'string' && /^sha256-[A-Za-z0-9+/]{43}=$/.test(value)
const runtime = (release, entry) => site + '/runtime/' + release.version + '/' + entry + '.js'
const options = { credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' }

async function stage(release, entry, timeout) {
  const response = await fetch(runtime(release, entry), {
    ...options,
    cache: 'force-cache',
    integrity: release[entry],
    signal: AbortSignal.timeout(timeout),
  })
  if (!response.ok || !/javascript/.test(response.headers.get('content-type'))) return false
  await response.arrayBuffer()
  return true
}

// The packaged viewer stays intact on disk. A newer browser module runs at
// the original local address, so local storage, adoptions and edits stay put.
// Accept only a version and integrity hashes, never a URL from the manifest.
async function loadInstalled(entry) {
  if (!local || import.meta.url.startsWith(site + '/runtime/') || !navigator.onLine) return false
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (!valid(saved?.version) || saved.version === bundled || !integrity(saved[entry])) return false
    // A slow or unreachable origin must not strand a downloaded Zoo on startup.
    if (!(await stage(saved, entry, 4000))) return false
    const url = runtime(saved, entry)
    const script = document.createElement('script')
    script.type = 'module'
    script.integrity = saved[entry]
    script.crossOrigin = 'anonymous'
    script.referrerPolicy = 'no-referrer'
    script.src = url
    return await new Promise((resolve) => {
      script.onload = () => resolve(true)
      script.onerror = () => resolve(false)
      document.head.append(script)
    })
  } catch {
    return false
  }
}

export async function startFrontend(entry, start) {
  // An embedded chat app runs its own snapshot. Reloading the host could
  // discard session-only changes, and it may prohibit network requests.
  if (inChatPreview()) {
    start()
    return
  }
  if (await loadInstalled(entry)) return
  const ready = start()
  if (!valid(window.zooRelease)) return
  let checked = Date.now()
  // A local copy can be opened for just a few minutes at a time. Carry
  // the deadline forward across those visits, including an offline restart.
  const lastCheck = key + ':checked'
  if (local) {
    try {
      const previous = Number(localStorage.getItem(lastCheck))
      if (previous > 0 && previous <= checked) checked = previous
      else localStorage.setItem(lastCheck, String(checked))
    } catch {}
  }
  let busy = false
  let pending
  let retry
  let timer
  function apply() {
    clearTimeout(retry)
    if (!pending || document.hidden || !navigator.onLine) return
    if (!ready()) {
      retry = setTimeout(apply, 1000)
      return
    }
    try {
      if (local) {
        if (pending.version === bundled) localStorage.removeItem(key)
        else localStorage.setItem(key, JSON.stringify(pending))
      }
      pending = null
      location.reload()
    } catch {
      // Storage may be disabled. Keep the working viewer in this tab.
    }
  }
  async function check() {
    if (busy || document.hidden || !navigator.onLine) return
    checked = Date.now()
    busy = true
    try {
      if (local) {
        try {
          localStorage.setItem(lastCheck, String(checked))
        } catch {}
      }
      const url = (local ? site : location.origin) + '/version.json'
      const response = await fetch(url, { ...options, cache: 'no-store', signal: AbortSignal.timeout(8000) })
      if (!response.ok) return
      const { version, viewer, profile } = await response.json()
      if (!valid(version)) return
      if (version === window.zooRelease) {
        pending = null
        return
      }
      const release = { version, viewer, profile }
      if (local && version !== bundled) {
        if (!integrity(viewer) || !integrity(profile)) return
        // Stage and verify before leaving a working tab, even on slow connections.
        if (!(await stage(release, entry, 30000))) return
      }
      pending = release
      apply()
    } catch {
      // An offline, incomplete or damaged release never replaces the current Zoo.
    } finally {
      busy = false
      schedule()
    }
  }
  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(check, Math.max(0, interval - (Date.now() - checked)))
  }
  const wake = () => {
    if (Date.now() - checked >= interval) check()
    else apply()
  }
  schedule()
  window.addEventListener('online', check)
  window.addEventListener('pageshow', wake)
  document.addEventListener('visibilitychange', wake)
}
