import { writeFileSync, mkdirSync } from 'node:fs'
import { edition } from '../public/edition.js'
import { loadCreators } from '../src/creators.js'

const { animal } = loadCreators().find(({ author }) => author.handle === 'suhan1996')
const destination = new URL('../examples/', import.meta.url)
mkdirSync(destination, { recursive: true })
writeFileSync(new URL('sketch.js', destination), edition([animal]))
