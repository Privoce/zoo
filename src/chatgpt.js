import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server'
import { z } from 'zod'

// MCP Apps hosts cache templates by URI. Bump this version for incompatible changes.
const uri = 'ui://zoo/field-v1.html'
const views = z.enum(['zoo', 'library', 'gallery'])

function template(origin) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="referrer" content="no-referrer">
  <title>Zoo</title>
  <style>
    html, body, main { margin: 0; width: 100%; height: 100%; overflow: hidden; background: #f6f5ef }
    canvas { display: block; touch-action: none; outline: none; user-select: none; -webkit-user-select: none }
    #fallback { position: fixed; inset: 0; display: grid; place-items: center; font: 600 18px system-ui; color: #171715 }
  </style>
</head>
<body>
  <main></main>
  <a id="fallback" href="${origin}/viewer.html" target="_blank" rel="noopener noreferrer">Open Zoo ↗</a>
  <script src="${origin}/p5.min.js" crossorigin="anonymous"></script>
  <script type="module" src="${origin}/chatgpt.js" crossorigin="anonymous"></script>
</body>
</html>`
}

export function registerZooViewer(server, base) {
  // Only the configured public origin supplies code and data to the sandbox.
  const origin = new URL(base).origin
  const domains = [origin]
  const ui = {
    domain: origin,
    prefersBorder: true,
    csp: { connectDomains: domains, resourceDomains: domains },
  }
  const meta = {
    ui,
    'openai/ui': { availableDisplayModes: ['inline', 'fullscreen'] },
    'openai/widgetDescription': 'Interactive Zoo canvas. Drag animals, browse the library, or adopt locally.',
    'openai/widgetDomain': origin,
    'openai/widgetPrefersBorder': true,
    'openai/widgetCSP': { connect_domains: domains, resource_domains: domains, redirect_domains: domains },
  }
  registerAppResource(server, 'Zoo', uri, { _meta: { ui } }, () => ({
    contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: template(origin), _meta: meta }],
  }))
  registerAppTool(
    server,
    'show_zoo',
    {
      title: 'Open Zoo',
      description:
        'Use when the user wants to see or play with Zoo in chat. Show the interactive p5.js canvas by default, the library to choose animals, or the gallery to preview them. Opening a view does not adopt or publish anything.',
      inputSchema: z.strictObject({ view: views.optional() }),
      outputSchema: z.strictObject({ view: views, url: z.url() }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      _meta: {
        securitySchemes: [{ type: 'noauth' }],
        ui: { resourceUri: uri },
        'openai/outputTemplate': uri,
        'openai/toolInvocation/invoking': 'Opening Zoo…',
        'openai/toolInvocation/invoked': 'Zoo is ready',
      },
    },
    ({ view = 'zoo' }) => {
      const url = origin + '/viewer.html' + (view === 'zoo' ? '' : '?' + view)
      return {
        structuredContent: { view, url },
        content: [{ type: 'text', text: `[Open Zoo in your browser](${url})` }],
      }
    },
  )
}
