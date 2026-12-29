import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'

// A file: preview cannot import the homepage's ES modules. Use the same
// deferred classic script for that preview and the web, including the p5 field.
export function landingScript() {
  const { buildSync } = createRequire(import.meta.url)('esbuild')
  const license = readFileSync(new URL('../node_modules/acorn/LICENSE', import.meta.url), 'utf8')
  const { outputFiles } = buildSync({
    entryPoints: [fileURLToPath(new URL('../public/home.js', import.meta.url))],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    write: false,
    define: { 'import.meta.url': 'document.currentScript.src' },
    banner: { js: '/* Acorn\n' + license + '*/' },
  })
  return Buffer.from(outputFiles[0].contents)
}

// Each update is a single integrity-checked browser module. The host provides
// p5 and any personal data, while the module supplies its own public catalog.
export function releaseFiles(files, version) {
  const { buildSync } = createRequire(import.meta.url)('esbuild')
  const license = readFileSync(new URL('../node_modules/acorn/LICENSE', import.meta.url), 'utf8')
  const outdir = 'runtime/' + version
  const { outputFiles, metafile } = buildSync({
    absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
    entryPoints: { viewer: 'public/app.js', profile: 'public/profile.js' },
    outdir,
    bundle: true,
    platform: 'browser',
    format: 'esm',
    target: 'es2022',
    write: false,
    metafile: true,
    // Exports of the user's drawing depend on the original function names.
    minify: false,
    banner: { js: '/* Acorn\n' + license + '*/\n' + files.get('zoo-data.js').toString() },
  })
  const manifest = { version }
  const release = new Map()
  for (const file of outputFiles) {
    const name = basename(file.path, '.js')
    const path = outdir + '/' + name + '.js'
    if (metafile.outputs[path].imports.length) throw Error('Unexpected import in ' + path)
    const bytes = Buffer.from(file.contents)
    manifest[name] = 'sha256-' + createHash('sha256').update(bytes).digest('base64')
    release.set(path, bytes)
  }
  release.set('version.json', JSON.stringify(manifest))
  return release
}
