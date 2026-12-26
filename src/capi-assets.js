import { readFileSync } from 'node:fs'
import { zipSync } from 'fflate'

// The SDK distributes small, human-readable resources. The archive also contains
// the actual canvas client, the p5 runtime and a dependency-free local launcher.
export function capiAssets(pack) {
  const files = Object.fromEntries(pack.files.map((f) => [f.name, Buffer.from(f.text)]))
  files['p5.min.js'] = readFileSync(new URL('../node_modules/p5/lib/p5.min.js', import.meta.url))
  const offline = { ...files }
  for (const name of [
    'abilities.js',
    'animals.js',
    'app.js',
    'author.js',
    'client.js',
    'companion.js',
    'edition.js',
    'field.js',
    'panels.js',
    'press.js',
    'preview.js',
    'profile.html',
    'profile.js',
    'social.js',
    'starter.js',
    'typing.js',
    'run.mjs',
  ]) {
    offline[name] = readFileSync(new URL('../public/' + name, import.meta.url))
  }
  const viewer = readFileSync(new URL('../public/viewer.html', import.meta.url), 'utf8')
  offline['viewer.html'] = Buffer.from(
    viewer.replace(
      '<script type="module"',
      '<script src="./mine.js?edit"></script>\n    <script src="./subscriptions.js?edit"></script>\n    <script src="./greeting.js"></script>\n    <script type="module"',
    ),
  )
  files['capi.zip'] = Buffer.from(zipSync(offline, { level: 6, mtime: new Date(2026, 0, 1) }))
  return files
}
