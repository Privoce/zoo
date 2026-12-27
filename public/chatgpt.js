import { App } from './mcp-app.js'

// This module runs in the host's sandbox, at a different origin from Zoo.
// The host can propose a draft. The user's edits, saves and adoptions stay here.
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

const widget = {
  origin,
  ...localChoices(),
  view: 'zoo',
  async open(url) {
    if (!/^https?:\/\//i.test(url)) return
    if (app.getHostCapabilities()?.openLinks) return app.openLink({ url })
    if (window.openai?.openExternal) return window.openai.openExternal({ href: url })
    window.open(url, '_blank', 'noopener,noreferrer')
  },
}

// A host may deliver the same result through MCP Apps and OpenAI globals.
// An explicit new tool call can reopen even an identical, dismissed draft.
let lastDesign
function show(output) {
  const view = output?.view
  if (view === 'design') {
    const draft = output.design
    if (
      lastDesign &&
      draft &&
      Object.keys(lastDesign).length === Object.keys(draft).length &&
      Object.keys(lastDesign).every((key) => Object.hasOwn(draft, key) && lastDesign[key] === draft[key])
    )
      return
    lastDesign = draft
  } else {
    if (!['zoo', 'library', 'gallery'].includes(view) || widget.view === view) return
    lastDesign = undefined
  }
  widget.design = lastDesign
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

app.addEventListener('toolinput', () => {
  lastDesign = undefined
})
app.addEventListener('toolresult', ({ structuredContent, isError }) => {
  if (!isError) show(structuredContent)
})
app.addEventListener('hostcontextchanged', fit)
window.addEventListener('openai:set_globals', (event) => show(event.detail?.globals?.toolOutput))
show(window.openai?.toolOutput)

async function start() {
  try {
    await app.connect(undefined, { timeout: 3000 })
    // Only the user's Continue action invokes this bridge. Hosts may support
    // other message types without accepting a plain text prompt.
    if (app.getHostCapabilities()?.message?.text) {
      widget.chatPrompt = async (text) => {
        const result = await app.sendMessage({ role: 'user', content: [{ type: 'text', text }] })
        if (result.isError) {
          const { L } = await import('./i18n.js')
          throw Error(L('Host declined the chat message.', '聊天应用未接受这条消息。'))
        }
        return true
      }
    }
    await fit()
  } catch {
    window.openai?.notifyIntrinsicHeight?.(480)
  }
  // Some ChatGPT hosts expose only the compatibility bridge. Never retry a
  // declined message through it, which could send the same request twice.
  if (!widget.chatPrompt && typeof window.openai?.sendFollowUpMessage === 'function') {
    widget.chatPrompt = (prompt) => window.openai.sendFollowUpMessage({ prompt })
  }
  // The tool reply language is per request. Initialize i18n only after the
  // host locale and the reader's stored preference are available.
  widget.locale = app.getHostContext()?.locale ?? window.openai?.locale
  window.zooWidget = widget
  await import('./app.js')
  document.getElementById('fallback')?.remove()
}

if (window.p5) void start()
