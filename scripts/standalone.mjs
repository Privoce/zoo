import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'

// A downloaded viewer has no server, module loader, or network access.
// Keep the same p5 app and reviewed feeds as the hosted viewer.
export function standalone(files) {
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
  const directory = JSON.parse(files.get('creators.json'))
  const feeds = {}
  for (const { author } of directory) {
    const id = 'creator_' + author.handle
    feeds[id] = files.get('feed/' + id + '.xml')
  }
  const snapshot = JSON.stringify({ directory, feeds }).replaceAll('<', '\\u003c')
  const hashes = []
  function inline(code, type = '') {
    const text = code.replace(/\r\n?/g, '\n').replace(/<\/script/gi, '<\\/script')
    hashes.push("'sha256-" + createHash('sha256').update(text).digest('base64') + "'")
    return '<script' + type + '>' + text + '</script>'
  }
  const p5 = inline(files.get('p5.min.js').toString())
  const app = inline(
    '/* Acorn\n' +
      read('node_modules/acorn/LICENSE') +
      '*/\nwindow.zooSnapshot = ' +
      snapshot +
      ';\n' +
      outputFiles[0].text,
    ' type="module"',
  )
  const policy =
    "default-src 'none'; script-src " +
    hashes.join(' ') +
    "; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'"
  return read('public/viewer.html')
    .replace(
      '<meta charset="utf-8" />',
      (match) => match + '\n    <meta http-equiv="Content-Security-Policy" content="' + policy + '" />',
    )
    .replace('<script defer src="p5.min.js"></script>', () => p5)
    .replace('<script type="module" src="app.js"></script>', () => app)
}
