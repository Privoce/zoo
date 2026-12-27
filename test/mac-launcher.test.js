import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

test(
  'macOS double-click uses an existing environment or opens the standalone edition',
  { skip: process.platform !== 'darwin' },
  (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'Zoo launcher-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const file = (name) => join(dir, name)
    const stub = (name, body) => writeFileSync(file(name), '#!/bin/sh\n' + body + '\n', { mode: 0o755 })
    // Keep Homebrew and the user's PATH out of this disposable launcher copy.
    const script = readFileSync(new URL('../启动 Zoo.command', import.meta.url), 'utf8')
    writeFileSync(file('启动 Zoo.command'), script.replace('/opt/homebrew/bin:/usr/local/bin:', ''))
    stub('open', 'echo "open $1"')
    stub('npm', 'exit 90')
    stub('curl', 'echo \'{"service":"zoo"}\'')
    symlinkSync('/usr/bin/grep', file('grep'))
    function check(expected) {
      const result = spawnSync('/bin/zsh', ['-f', file('启动 Zoo.command')], {
        env: { PATH: dir, PORT: '4721' },
        encoding: 'utf8',
        timeout: 3000,
      })
      assert.equal(result.status, 0, result.stderr)
      assert.equal(result.stdout.trim(), 'open ' + expected)
    }
    stub('node', 'echo v24.0.0')
    check('https://zoo.voce.chat/Zoo.html')
    rmSync(file('node'))
    mkdirSync(file('node_modules'))
    writeFileSync(file('package.json'), '{"dependencies":{"express":"1"}}')
    check('https://zoo.voce.chat/Zoo.html')
    writeFileSync(file('Zoo.html'), 'single file')
    stub('node', 'exit 1')
    check('Zoo.html')
    mkdirSync(file('dist'))
    writeFileSync(file('dist/Zoo.html'), 'built file')
    stub('node', 'echo v22.10.0')
    check('dist/Zoo.html')
    rmSync(file('node'))
    symlinkSync(process.execPath, file('node'))
    check('dist/Zoo.html')
    mkdirSync(file('node_modules/express'))
    writeFileSync(file('node_modules/express/index.js'), '')
    check('dist/Zoo.html')
    mkdirSync(file('node_modules/esbuild'))
    writeFileSync(file('node_modules/esbuild/index.js'), '')
    check('http://127.0.0.1:4721')
  },
)
