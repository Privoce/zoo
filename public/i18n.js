// Also serialized into the offline p5 preview. Keep detection self-contained.
export function deviceLanguage(browser) {
  const choices = [...(browser?.languages || []), browser?.language]
  for (const tag of choices) {
    const base = tag?.toLowerCase().split(/[-_]/)[0]
    if (base === 'en' || base === 'zh') return base
  }
  return 'en'
}

const key = 'zoo:language'
const locale = globalThis.zooWidget?.locale
const device = deviceLanguage(locale ? { language: locale } : globalThis.navigator)
function preference() {
  if (typeof window === 'undefined' || window.zooWidget) return
  try {
    return globalThis.localStorage?.getItem(key)
  } catch {
    return globalThis.history?.state?.zooLanguage
  }
}

const saved = preference()
const active = saved === 'en' || saved === 'zh' ? saved : device
export const language = () => active
export const L = (en, zh) => (active === 'zh' ? zh : en)

// Returning to the device language restores automatic selection. There is no
// persistent preference until the reader explicitly asks for another language.
export function toggleLanguage() {
  const next = L('zh', 'en')
  try {
    if (next === device) localStorage.removeItem(key)
    else localStorage.setItem(key, next)
  } catch {
    // With storage disabled, keep the choice within this history entry.
    history.replaceState({ ...history.state, zooLanguage: next === device ? null : next }, '')
  }
  location.reload()
}
