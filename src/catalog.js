import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { attachGuestPosts } from './posts.js'
import { playerMarker } from '../public/edition.js'
import { galleryHandle, starterAnimal } from '../public/starter.js'
import { galleryDirectory, gallerySources, loadCreators, validateCreator } from './creators.js'

// Attribute each project sketch explicitly. Gallery membership alone says
// nothing about who drew a character. Keep its subscription ID independent.
const credits = new Map([
  ['milo', 'suhan1996'],
  ['vela', 'suhan1996'],
  ['yuzu', 'suhan1996'],
])

// Read the reviewed gallery files as data. Only the drawing before the player
// marker belongs in a profile, never the standalone setup() or draw() code.
function galleryAnimal(dir, id) {
  // milo.js is a generated ZOO/1 player. Always use the same source as the
  // starter, never a user's local copy or a duplicate of the cat renderer.
  if (id === 'milo') return starterAnimal
  const file = join(dir, id + '.js')
  const [header, ...lines] = readFileSync(file, 'utf8').split(/\r?\n/)
  const end = lines.indexOf(playerMarker)
  const prefix = '// ZOO/2 '
  if (!header.startsWith(prefix)) throw Error('Invalid Zoo gallery file: ' + id)
  const sketch = (end < 0 ? lines : lines.slice(0, end)).join('\n').trimEnd()
  return { ...JSON.parse(header.slice(prefix.length)), sketch }
}

function galleryCard(dir, id, artist) {
  const animal = galleryAnimal(dir, id)
  const { name, bio, links } = artist ?? { name: 'Uncredited', bio: '', links: [] }
  const author = { handle: galleryHandle(id), name, bio, links }
  return validateCreator({ author, animal }, author.handle)
}

export function loadCatalog(creatorsDir, drawings = galleryDirectory) {
  const ids = gallerySources(drawings)
  const profiles = loadCreators(creatorsDir, ids)
  attachGuestPosts(profiles, join(creatorsDir ?? fileURLToPath(new URL('../animals/', import.meta.url)), 'posts'))
  const artists = new Map(profiles.map(({ author }) => [author.handle, author]))
  return [...profiles, ...ids.map((id) => galleryCard(drawings, id, artists.get(credits.get(id))))]
}
