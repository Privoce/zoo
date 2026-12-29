import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { zipSync } from 'fflate'
import { createCharacterRuntime } from '../public/character.js'
import { localDirectory } from '../public/starter.js'
import { frontendVersion } from '../scripts/version.mjs'
import { standalone } from '../scripts/standalone.mjs'

const parserFile = (name) => readFileSync(new URL('../node_modules/acorn/' + name, import.meta.url))
const license = '/* Acorn\n' + parserFile('LICENSE') + '*/\n'
export const browserParser = () => Buffer.from(license + parserFile('dist/acorn.mjs'))

const p5Runtime = () => readFileSync(new URL('../node_modules/p5/lib/p5.min.js', import.meta.url))

// One public snapshot for the site, the editable folder and the single-file viewer.
// Escape markup so this exact payload is safe to inline in the downloaded HTML.
export function releaseSnapshot(directory, feeds) {
  const json = JSON.stringify({ directory, feeds })
  const version = createHash('sha256').update(json).digest('hex')
  const payload =
    'window.zooSnapshot = ' +
    json.replaceAll('<', '\\u003c') +
    ';\nwindow.zooSnapshotVersion = "' +
    version +
    '";\n'
  const release = frontendVersion(
    new Map([
      ['zoo-data.js', payload],
      ['acorn.js', browserParser()],
      ['p5.min.js', p5Runtime()],
    ]),
  )
  return { version: release, script: payload + 'window.zooRelease = "' + release + '";\n' }
}

export function browserSnapshot(directory, feeds) {
  return releaseSnapshot(directory, feeds).script
}

export function capiAssets(pack, snapshotScript) {
  const files = Object.fromEntries(pack.files.map((f) => [f.name, Buffer.from(f.text)]))
  const directory = JSON.parse(files['creators.json'])
  files['directory.js'] = Buffer.from(localDirectory(directory))
  files['p5.min.js'] = p5Runtime()
  // file:// cannot import ES modules. Load the exact same interpreter as a
  // classic script there, without requesting a CDN or enabling unsafe-eval.
  files['artist.js'] = Buffer.from(
    license +
      parserFile('dist/acorn.js') +
      '\n;window.zooPaint = (' +
      createCharacterRuntime.toString() +
      ')(window.acorn.parse).paintCharacter\n',
  )
  const offline = { ...files }
  offline['acorn.js'] = browserParser()
  offline['zoo-data.js'] = Buffer.from(
    snapshotScript ?? browserSnapshot(directory, { creator_suhan1996: files['feed.xml'].toString() }),
  )
  for (const name of [
    'abilities.js',
    'animals.js',
    'app.js',
    'author.js',
    'calls.js',
    'character.js',
    'client.js',
    'companion.js',
    'design.js',
    'edition.js',
    'field.js',
    'i18n.js',
    'origins.js',
    'panels.js',
    'portable.js',
    'agent-panel.js',
    'press.js',
    'preview.js',
    'profile.html',
    'profile.js',
    'settings.js',
    'social.js',
    'starter.js',
    'typing.js',
    'updates.js',
    'draft.js',
    'launch.mjs',
    'run.mjs',
  ]) {
    offline[name] = readFileSync(new URL('../public/' + name, import.meta.url))
  }
  offline['profile.html'] = Buffer.from(offline['profile.html'].toString().replace('<html ', '<html data-kit '))
  const viewer = readFileSync(new URL('../public/viewer.html', import.meta.url), 'utf8')
  offline['viewer.html'] = Buffer.from(
    viewer.replace(
      '<script type="module"',
      '<script src="./mine.js?edit"></script>\n    <script src="./subscriptions.js?edit"></script>\n    <script src="./greeting.js"></script>\n    <script type="module"',
    ),
  )
  // The archive and the single-file download share the same local entry point.
  files['Zoo.html'] = Buffer.from(standalone(offline))
  offline['Zoo.html'] = files['Zoo.html']
  files['capi.zip'] = Buffer.from(zipSync(offline, { level: 6, mtime: new Date(2026, 0, 1) }))
  return files
}
