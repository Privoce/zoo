import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { site } from '../public/origins.js'
import { starterAnimal } from '../public/starter.js'

// Some attachment viewers render HTML but remove or block scripts. Only
// include the two reviewed drawings, never the chat example's controls or data.
function starterPreview(example) {
  const animals = example.match(/<svg\b[^>]*>[\s\S]*?<\/svg>/g)
  if (animals?.length !== 2) throw Error('Missing Zoo starter drawings')
  return `<section id="starter-preview" aria-label="Zoo starter preview">
      <figure>${animals[0]}<figcaption>Milo</figcaption></figure>
      <figure>${animals[1]}<figcaption>Capybara</figcaption></figure>
      <p>Starter preview · The interactive Zoo needs JavaScript.</p>
    </section>`
}

const previewStyle = `
      #starter-preview {
        position: fixed;
        inset: 0;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        place-content: center;
        gap: 16px min(4vw, 24px);
        max-width: 570px;
        margin: auto;
        text-align: center;
        color: #171715;
        font: 600 16px/1.4 system-ui, sans-serif;
        animation: wait-for-zoo 0s 300ms backwards;
      }
      @keyframes wait-for-zoo { from { visibility: hidden; } }
      #starter-preview figure { margin: 0; }
      #starter-preview svg { display: block; width: min(44vw, 52vh, 270px); margin: auto; }
      #starter-preview svg > path:first-child {
        fill: currentColor;
        stroke: currentColor;
        stroke-opacity: .13;
        stroke-width: 9;
      }
      #starter-preview figure:first-child circle { fill: color-mix(in srgb, currentColor 72%, white); }
      #starter-preview p { grid-column: 1/-1; margin: 0 1em; font-size: 14px; font-weight: 400; }
    `

// A downloaded viewer needs no server, module loader, or network to run.
// Keep the same p5 app and reviewed feeds as the hosted viewer.
export function standalone(files) {
  // Only the static build and local development server need the bundler.
  const { buildSync } = createRequire(import.meta.url)('esbuild')
  const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
  const { outputFiles } = buildSync({
    entryPoints: [fileURLToPath(new URL('../public/app.js', import.meta.url))],
    bundle: true,
    format: 'esm',
    target: 'es2022',
    write: false,
    // Standalone .js exports serialize the source of our drawing functions.
    minify: false,
  })
  const snapshot = files['zoo-data.js'].toString()
  const hashes = []
  function inline(code, type = '') {
    const text = code.replace(/\r\n?/g, '\n').replace(/<\/script/gi, '<\\/script')
    hashes.push("'sha256-" + createHash('sha256').update(text).digest('base64') + "'")
    return '<script' + type + '>' + text + '</script>'
  }
  const p5 = inline(files['p5.min.js'].toString())
  const app = inline(
    '/* Acorn\n' + read('node_modules/acorn/LICENSE') + '*/\n' + snapshot + '\n' + outputFiles[0].text,
    ' type="module"',
  )
  const policy =
    "default-src 'none'; script-src " +
    hashes.join(' ') +
    ` ${site}/runtime/; connect-src ${site}/api/characters ${site}/api/catalog.json ${site}/version.json ${site}/runtime/; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'`
  // Local edits touch only this inert block, outside the executable script hashes.
  const data = JSON.stringify({ pet: starterAnimal, subscriptions: { creator_suhan1996: 'adopt' } }).replaceAll(
    '<',
    '\\u003c',
  )
  return (
    read('public/viewer.html')
      .replace(
        '<meta charset="utf-8" />',
        (match) =>
          match +
          '\n    <meta http-equiv="Content-Security-Policy" content="' +
          policy +
          '" />\n    <script type="application/json" id="zoo-data">' +
          data +
          '</script>',
      )
      .replace('</style>', () => previewStyle + '</style>')
      .replace('<script defer src="p5.min.js"></script>', '')
      .replace('<script src="zoo-data.js"></script>', '')
      .replace('<script type="module" src="app.js"></script>', '')
      // Keep the starter visible even to viewers that truncate large attachments.
      .replace('<main></main>', () => '<main>' + starterPreview(read('examples/chat-preview.html')) + '</main>')
      .replace('</body>', () => p5 + '\n' + app + '\n  </body>')
  )
}
