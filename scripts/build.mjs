import { cpSync, copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { loadCreators } from '../src/creators.js'
import { capiPack } from '../src/capi.js'
import { capiAssets } from '../src/capi-assets.js'

const creators = loadCreators()
rmSync('dist', { recursive: true, force: true })
cpSync('public', 'dist', { recursive: true })
writeFileSync('dist/creators.json', JSON.stringify(creators))
copyFileSync('node_modules/p5/lib/p5.min.js', 'dist/p5.min.js')
const base = new URL(process.env.ZOO_ORIGIN || 'https://zoo-mcp-library.vercel.app').origin
mkdirSync('dist/capi')
for (const [name, bytes] of Object.entries(capiAssets(capiPack(base, creators)))) {
  writeFileSync('dist/capi/' + name, bytes)
}
