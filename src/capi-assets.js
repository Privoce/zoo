import { readFileSync } from 'node:fs'
import { zipSync } from 'fflate'

// The MCP server sends small text resources. Keep the p5 runtime in the download.
export function capiAssets(pack) {
  const files = Object.fromEntries(pack.files.map((f) => [f.name, Buffer.from(f.text)]))
  files['p5.min.js'] = readFileSync(new URL('../node_modules/p5/lib/p5.min.js', import.meta.url))
  files['capi.zip'] = Buffer.from(zipSync(files, { level: 6, mtime: new Date(2026, 0, 1) }))
  return files
}
