import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { galleryIds } from '../public/starter.js'
import { edition, playerMarker } from '../public/edition.js'
import { loadCreators } from '../src/creators.js'

const { animal } = loadCreators().find(({ author }) => author.handle === 'suhan1996')
const destination = new URL('../examples/', import.meta.url)
mkdirSync(destination, { recursive: true })
writeFileSync(new URL('sketch.js', destination), edition([animal]))
for (const name of galleryIds) {
  const path = new URL('characters/' + name + '.js', destination)
  const [header, ...lines] = readFileSync(path, 'utf8').split('\n')
  const sketch = lines
    .join('\n')
    .split('\n' + playerMarker)[0]
    .trimEnd()
  writeFileSync(path, edition([{ ...JSON.parse(header.slice(9)), sketch }]))
}
