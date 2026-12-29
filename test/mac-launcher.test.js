import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

function launcher(t) {
  const dir = mkdtempSync(join(tmpdir(), 'Zoo launcher-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = (name) => join(dir, name)
  const stub = (name, body) => writeFileSync(file(name), '#!/bin/sh\n' + body + '\n', { mode: 0o755 })
  writeFileSync(file('启动 Zoo.command'), readFileSync(new URL('../启动 Zoo.command', import.meta.url)))
  // Isolate the launcher from installed runtimes and the network.
  for (const cmd of ['/usr/bin/mktemp', '/usr/bin/grep', '/usr/bin/tail', '/bin/rm', '/bin/mv'])
    symlinkSync(cmd, file(cmd.split('/').at(-1)))
  stub('open', 'echo "open $1"')
  stub('curl', 'exit 99')
  const run = () => {
    const result = spawnSync('/bin/zsh', ['-f', file('启动 Zoo.command')], {
      env: { PATH: dir },
      encoding: 'utf8',
      timeout: 3000,
    })
    assert.deepEqual(
      readdirSync(dir).filter((name) => name.startsWith('.Zoo.')),
      [],
    )
    return result
  }
  function check(expected) {
    const result = run()
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stdout.trim(), 'open ' + expected)
  }
  return { file, stub, run, check }
}

const mac = { skip: process.platform !== 'darwin' }

test('macOS opens the same local file offline with or without Node installed', mac, (t) => {
  const { file, stub, check } = launcher(t)
  mkdirSync(file('dist'))
  writeFileSync(file('dist/Zoo.html'), 'built file')
  check('dist/Zoo.html')
  mkdirSync(file('node_modules'))
  stub('node', 'echo called >> runtime; echo v24.0.0')
  stub('npm', 'echo called >> runtime; exit 90')
  check('dist/Zoo.html')
  writeFileSync(file('Zoo.html'), 'existing file')
  check('Zoo.html')
  assert.equal(existsSync(file('runtime')), false)
})

test('macOS downloads the standalone file once and rejects incomplete downloads', mac, (t) => {
  const { file, stub, run, check } = launcher(t)
  const html = '<!doctype html><title>Zoo</title>\n</html>'
  for (const response of [`echo '${html}'; exit 18`, 'echo "<title>Zoo</title>"', 'echo "</html>"']) {
    stub('curl', response)
    const result = run()
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.equal(existsSync(file('Zoo.html')), false)
  }
  stub('curl', `echo "$@" > request; echo '${html}'`)
  check('Zoo.html')
  assert.ok(readFileSync(file('request'), 'utf8').includes('https://zoo.voce.chat/Zoo.html'))
  assert.equal(readFileSync(file('Zoo.html'), 'utf8').trim(), html)
  stub('curl', 'exit 99')
  check('Zoo.html')
})

test('macOS preserves a local copy created during a download', mac, (t) => {
  const { file, stub, check } = launcher(t)
  stub('curl', 'echo existing > Zoo.html; echo "<title>Zoo</title>\n</html>"')
  check('Zoo.html')
  assert.equal(readFileSync(file('Zoo.html'), 'utf8').trim(), 'existing')
})
