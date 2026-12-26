import { writeFileSync, mkdirSync } from 'node:fs'
import { galleryHandle, galleryIds } from '../public/starter.js'
import { edition } from '../public/edition.js'
import { loadCatalog } from '../src/catalog.js'

const catalog = loadCatalog()
const sketch = (handle) => edition([catalog.find(({ author }) => author.handle === handle).animal])
const destination = new URL('../examples/', import.meta.url)
mkdirSync(destination, { recursive: true })
writeFileSync(new URL('sketch.js', destination), sketch('suhan1996'))
for (const name of galleryIds) {
  const path = new URL('characters/' + name + '.js', destination)
  writeFileSync(path, sketch(galleryHandle(name)))
}
