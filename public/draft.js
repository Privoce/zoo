import { validateDesign } from './design.js'
import { sameAppearance } from './starter.js'

// Each tab owns its current preview. Keep it separate from the saved animal,
// private profile data, and the link someone might copy from the address bar.
const key = 'zoo:preview:v1'
const appearance = ({ name, species, color, sketch }) => ({ name, species, color, sketch })

export function previewDrafts(tab) {
  // Some in-app views and local files deny storage but keep the history
  // entry on reload. Preserve any other state (e.g. language) in that entry.
  function read() {
    try {
      return tab.sessionStorage.getItem(key) ?? tab.history.state?.[key]
    } catch {
      return tab.history.state?.[key]
    }
  }
  function write(text) {
    let stored = false
    try {
      if (text) tab.sessionStorage.setItem(key, text)
      else tab.sessionStorage.removeItem(key)
      stored = true
    } catch {
      // Remove an older draft if replacing it exceeded the storage quota.
      try {
        tab.sessionStorage.removeItem(key)
      } catch {}
    }
    try {
      if (!stored || tab.history.state?.[key]) {
        const state = { ...tab.history.state }
        if (stored || !text) delete state[key]
        else state[key] = text
        tab.history.replaceState(state, '')
      }
      return true
    } catch {
      return stored
    }
  }
  return {
    keep({ original, draft, starter, updated, session, lastLive }, revision) {
      return write(
        JSON.stringify({
          original: appearance(original),
          draft: appearance(draft),
          revision,
          ...(starter && { starter: true, updated: Boolean(updated), session, lastLive }),
        }),
      )
    },
    clear: () => write(null),
    restore(original, revision) {
      try {
        const text = read()
        if (!text) return
        const saved = JSON.parse(text)
        if (saved.revision === revision && sameAppearance(original, saved.original)) {
          // Treat restored drawings exactly like newly pasted, untrusted edits.
          const draft = validateDesign(saved.draft)
          if (draft.name && draft.color && draft.species) {
            if (!saved.starter) return { original, draft }
            const data = { original, draft, starter: true, started: true, updated: saved.updated === true }
            if (
              revision &&
              typeof saved.session === 'string' &&
              /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(saved.session)
            ) {
              data.session = saved.session
              if (typeof saved.lastLive === 'string') data.lastLive = saved.lastLive
            }
            return data
          }
        }
      } catch {
        // A corrupt or obsolete preview must never block the saved Zoo.
      }
      write(null)
    },
  }
}
