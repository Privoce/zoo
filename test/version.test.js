import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { parse } from 'acorn'
import { releaseFiles } from '../scripts/releases.mjs'
import { frontendVersion } from '../scripts/version.mjs'

test('the release version tracks served runtime bytes, independent of ordering or downloads', () => {
  const files = new Map([
    ['zoo-data.js', '动物'],
    ['acorn.js', Buffer.from('generated parser')],
  ])
  const version = frontendVersion(files)
  assert.match(version, /^[a-f0-9]{64}$/)
  assert.equal(frontendVersion(new Map([...files].reverse())), version)
  files.set('zoo-data.js', Buffer.from('动物'))
  files.set('Zoo.html', 'single file')
  files.set('capi/viewer.html', 'local kit')
  files.set('version.json', JSON.stringify({ version }))
  assert.equal(frontendVersion(files), version)
  for (const path of ['app.js', 'viewer.html', 'acorn.js', 'zoo-data.js', 'theme.css']) {
    assert.notEqual(frontendVersion(new Map(files).set(path, 'changed')), version, path)
  }
})

test('the manifest covers two self-contained browser modules with the same public snapshot', () => {
  const version = 'a'.repeat(64)
  const snapshot = `window.zooSnapshot = {"directory":[]};\nwindow.zooRelease = "${version}";\n`
  const files = releaseFiles(new Map([['zoo-data.js', Buffer.from(snapshot)]]), version)
  const manifest = JSON.parse(files.get('version.json'))
  assert.equal(manifest.version, version)
  assert.equal(files.size, 3)
  for (const name of ['viewer', 'profile']) {
    const bytes = files.get('runtime/' + version + '/' + name + '.js')
    assert.equal(manifest[name], 'sha256-' + createHash('sha256').update(bytes).digest('base64'))
    const code = bytes.toString()
    assert.ok(code.startsWith('/* Acorn\n'))
    assert.ok(code.includes(snapshot))
    assert.ok(code.includes('new window.p5('))
    const program = parse(code, { ecmaVersion: 'latest', sourceType: 'module' })
    assert.ok(!program.body.some((statement) => statement.type === 'ImportDeclaration'))
  }
})
