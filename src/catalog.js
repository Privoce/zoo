import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { playerMarker } from '../public/edition.js'
import { galleryHandle } from '../public/starter.js'
import { galleryDirectory, gallerySources, loadCreators, validateCreator } from './creators.js'

// Read the reviewed gallery files as data. Only the drawing before the player
// marker belongs in a profile, never the standalone setup() or draw() code.
function galleryCard(dir, id) {
  const file = join(dir, id + '.js')
  const [header, ...lines] = readFileSync(file, 'utf8').split(/\r?\n/)
  const end = lines.indexOf(playerMarker)
  const prefix = '// ZOO/2 '
  if (!header.startsWith(prefix)) throw Error('Invalid Zoo gallery file: ' + id)
  const sketch = (end < 0 ? lines : lines.slice(0, end)).join('\n').trimEnd()
  const animal = { ...JSON.parse(header.slice(prefix.length)), sketch }
  const author = { handle: galleryHandle(id), name: 'Zoo', bio: '', links: [] }
  return validateCreator({ author, animal }, author.handle)
}

export function loadCatalog(creatorsDir, drawings = galleryDirectory) {
  const ids = gallerySources(drawings)
  return [...loadCreators(creatorsDir, ids), ...ids.map((id) => galleryCard(drawings, id))]
}
