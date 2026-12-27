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
function preferences() {
  return globalThis.zooWidget?.storage ?? globalThis.localStorage
}
function preference() {
  if (typeof window === 'undefined') return
  try {
    return preferences()?.getItem(key)
  } catch {
    return globalThis.history?.state?.zooLanguage
  }
}

const saved = preference()
let active = saved === 'en' || saved === 'zh' ? saved : device
export const language = () => active
export const L = (en, zh) => (active === 'zh' ? zh : en)

// Returning to the device language restores automatic selection. There is no
// persistent preference until the reader explicitly asks for another language.
export function setLanguage(next) {
  if (!['en', 'zh'].includes(next)) return
  try {
    if (next === device) preferences().removeItem(key)
    else preferences().setItem(key, next)
  } catch {
    // With storage disabled, keep the choice within this history entry.
    if (!window.zooWidget)
      history.replaceState({ ...history.state, zooLanguage: next === device ? null : next }, '')
  }
  active = next
  document.documentElement.lang = next
}
