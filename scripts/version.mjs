import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../public/', import.meta.url))

// Match the site's root assets after build.mjs overlays the generated files.
// The standalone download and the release manifest can embed this version.
export function frontendVersion(generatedFiles) {
  const names = new Set([...readdirSync(root), ...generatedFiles.keys()])
  const hash = createHash('sha256')
  for (const name of [...names].sort()) {
    if (name === 'Zoo.html' || !/^[^/]+\.(?:js|html|css)$/.test(name)) continue
    const bytes = generatedFiles.get(name) ?? readFileSync(join(root, name))
    hash.update(JSON.stringify([name, Buffer.byteLength(bytes)])).update(bytes)
  }
  return hash.digest('hex')
}
