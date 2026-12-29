import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { site } from '../public/origins.js'
import { starterAnimal } from '../public/starter.js'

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
  return read('public/viewer.html')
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
    .replace('<script defer src="p5.min.js"></script>', '')
    .replace('<script src="zoo-data.js"></script>', '')
    .replace('<script type="module" src="app.js"></script>', '')
    .replace('</body>', () => p5 + '\n' + app + '\n  </body>')
}
