import { species } from './animals.js'

export const galleryIds = Object.freeze(['sumi', 'vela', 'yuzu'])
export const starterAnimal = Object.freeze({ name: 'Milo', species: 'cat', color: species.cat[1] })
export const templates = Object.entries(species).map(([species, [name, color, english]]) => ({
  species,
  name,
  english,
  color,
}))

export function localAnimal({ name, species, color, sketch }) {
  return (
    '// My Zoo animal · local p5.js data\nwindow.zooPet = ' +
    JSON.stringify({ name, species, color, sketch }) +
    '\n'
  )
}

// A script assignment also works when index.html is opened offline with file://.
export function localSubscriptions(subscriptions) {
  return 'window.zooSubscriptions = ' + JSON.stringify(subscriptions) + '\n'
}
