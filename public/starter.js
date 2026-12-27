import { species } from './animals.js'

export const galleryIds = Object.freeze(['milo', 'vela', 'yuzu'])
export const galleryHandle = (id) => 'zoo-' + id
export const starterAnimal = Object.freeze({ name: 'Milo', species: 'cat', color: species.cat[1] })

// Personal templates have no Library identity. Give the capybara its own
// coat and name so it can sit beside Han Su's Capybara on the same canvas.
const starterNames = {
  cat: starterAnimal.name,
  dog: 'Bean',
  rabbit: 'Lumi',
  fox: 'Pip',
  panda: 'Bao',
  deer: 'Fern',
  penguin: 'Pebble',
  frog: 'Moss',
  axolotl: 'Nori',
  flamingo: 'Rio',
  orangutan: 'Olli',
  capybara: 'Momo',
}
const starters = Object.entries(starterNames).map(([kind, name]) => ({
  name,
  species: kind,
  color: kind === 'capybara' ? '#b47852' : species[kind][1],
}))

// Only an untouched starter changes names when switching templates.
export function starterChoices(pet) {
  if (starters.some((model) => sameAppearance(pet, model))) return starters
  return starters.map((model) => ({ ...model, name: pet.name }))
}

// The public Milo and the personal starter can share a drawing. Compare the
// full design so a different cat, even one also named Milo, remains adoptable.
export function sameAppearance(a, b) {
  return (
    a.name === b.name &&
    a.species === b.species &&
    a.sketch === b.sketch &&
    a.color.toLowerCase() === b.color.toLowerCase()
  )
}

// Also serialized into capi.js. Only the unedited personal starter gets a new coat.
export function upgradeStarter(pet, starter) {
  return pet?.name === starter.name && pet.species === starter.species && pet.color === '#484bf4' && !pet.sketch
    ? { ...pet, color: starter.color }
    : pet
}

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

// Older Zoos stored feed-only choices as 'follow'. Both values represent
// the same adoption now. Absent IDs stay absent, including a removed Capybara.
export function adoptions(entries) {
  const selected = {}
  for (const [id, value] of Object.entries(entries))
    if (/^creator_[a-zA-Z0-9-]{1,39}$/.test(id) && (value === 'adopt' || value === 'follow'))
      selected[id] = 'adopt'
  return selected
}

// A script assignment also works when index.html is opened offline with file://.
export function localSubscriptions(subscriptions) {
  return 'window.zooSubscriptions = ' + JSON.stringify(adoptions(subscriptions)) + '\n'
}

// Keep the payload on its own JSON line. The launcher can re-read it as
// data, while a file:// page can load it locally without fetching anything.
export function localDirectory(entries) {
  const data = JSON.stringify(entries).replace(/[<\u2028\u2029]/g, (ch) =>
    ch === '<' ? '\\u003c' : ch === '\u2028' ? '\\u2028' : '\\u2029',
  )
  return 'window.zooDirectory =\n' + data + '\n'
}
