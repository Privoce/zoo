// Zoo serves the original address alongside its public custom domain.
export const site = 'https://zoo.voce.chat'
export const startURL = site + '/start'
export const legacySite = 'https://zoo-mcp-library.vercel.app'

// An AI app can render the complete file as a sandboxed attachment, srcdoc,
// or blob. Its editable data is part of the document in every case.
export const localDocument = () =>
  globalThis.location?.protocol === 'file:' ||
  !!globalThis.document?.querySelector('script#zoo-data[type="application/json"]')

// Chat HTML previews run on a separate host, sometimes with an opaque origin.
export const inChatPreview = () =>
  typeof document !== 'undefined' && !!document.querySelector('main[data-zoo-chat]')

// Local HTML files and embedded views can have opaque origins.
export function localChoices() {
  try {
    const store = window.localStorage
    store.setItem('zoo:probe', '1')
    store.removeItem('zoo:probe')
    return { storage: store, sessionOnly: false }
  } catch {
    // Some hosts provide an opaque origin. Keep the canvas usable for this view.
    const values = new Map()
    return {
      sessionOnly: true,
      storage: {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
        removeItem: (key) => values.delete(key),
      },
    }
  }
}
