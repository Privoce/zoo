import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { library, publicOrigin, staticFiles } from '../src/server.js'

const files = staticFiles(library(publicOrigin))
rmSync('dist', { recursive: true, force: true })
cpSync('public', 'dist', { recursive: true })
for (const [path, bytes] of files) {
  const out = 'dist/' + path
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, bytes)
}
