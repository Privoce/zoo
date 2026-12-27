import { App } from './mcp-app.js'

// This module runs in the host's sandbox, at a different origin from Zoo.
// Only the view name crosses the bridge. Adoption and appearance stay here.
const app = new App(
  { name: 'Zoo', version: '1.0.0' },
  { availableDisplayModes: ['inline', 'fullscreen'] },
  { autoResize: false },
)
const origin = new URL(import.meta.url).origin

function localChoices() {
  try {
    const store = window.localStorage
    store.setItem('zoo:probe', '1')
    store.removeItem('zoo:probe')
    return store
  } catch {
    // Some hosts provide an opaque origin. Keep the canvas usable for this view.
    const values = new Map()
    return {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    }
  }
}

const widget = {
  origin,
  storage: localChoices(),
  view: 'zoo',
  async open(url) {
    if (!/^https?:\/\//i.test(url)) return
    if (app.getHostCapabilities()?.openLinks) return app.openLink({ url })
    if (window.openai?.openExternal) return window.openai.openExternal({ href: url })
    window.open(url, '_blank', 'noopener,noreferrer')
  },
}

function show(view) {
  if (!['zoo', 'library', 'gallery'].includes(view) || widget.view === view) return
  widget.view = view
  window.dispatchEvent(new CustomEvent('zoo:view', { detail: view }))
}

// Give inline cards a useful initial height without measuring the canvas,
// which fills the host and would otherwise cause a resize feedback loop.
function fit() {
  const { displayMode, containerDimensions } = app.getHostContext() ?? {}
  if (displayMode === 'fullscreen' || containerDimensions?.height != null) return
  const height = Math.min(480, containerDimensions?.maxHeight ?? 480)
  return app.sendSizeChanged({ height })
}

app.ontoolresult = ({ structuredContent }) => show(structuredContent?.view)
app.onhostcontextchanged = fit
window.addEventListener('openai:set_globals', (event) => show(event.detail?.globals?.toolOutput?.view))
show(window.openai?.toolOutput?.view)

async function start() {
  try {
    await app.connect(undefined, { timeout: 3000 })
    await fit()
  } catch {
    window.openai?.notifyIntrinsicHeight?.(480)
  }
  widget.locale = app.getHostContext()?.locale ?? window.openai?.locale
  window.zooWidget = widget
  await import('./app.js')
  document.getElementById('fallback')?.remove()
}

if (window.p5) void start()
