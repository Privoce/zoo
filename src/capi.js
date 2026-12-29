import { readFileSync } from 'node:fs'
import { capiPage, capiSketch } from './capi-sketch.js'
import { creatorFeed, rss } from './library.js'
import { loadCatalog } from './catalog.js'
import { edition } from '../public/edition.js'
import { capiGesture, capiId, returnPrompt, template } from '../public/abilities.js'
import {
  galleryHandle,
  galleryIds,
  starterAnimal,
  templates,
  localAnimal,
  localSubscriptions,
} from '../public/starter.js'

const guides = {
  en: readFileSync(new URL('../public/zoo-prompt.en.md', import.meta.url), 'utf8'),
  zh: readFileSync(new URL('../public/zoo-prompt.md', import.meta.url), 'utf8'),
}
const localGuide = readFileSync(new URL('./local-ai.md', import.meta.url), 'utf8')
const editor = readFileSync(new URL('../public/edit.mjs', import.meta.url), 'utf8')
const starter = `// The local viewer plays this gesture once when opened with #greet.
// seconds runs from 0 to 3. Lift is a fraction of body height. Tilt uses radians.
window.capiGreeting = ${capiGesture.toString()}
`
const json = (data) => JSON.stringify(data, null, 2) + '\n'

export function capiPack(base, creators = loadCatalog(), language = 'en') {
  const { author, animal, posts } = creators.find((card) => card.author.handle === 'suhan1996')
  const id = capiId
  const feed = creatorFeed({ ...animal, id, author, posts }, base)
  const profile = { id, animal, author, rss: feed.author.feed }
  const personal = {
    starter: starterAnimal,
    local: {
      guide: 'AGENTS.md',
      start: 'Zoo.html',
      download: base + '/Zoo.html',
    },
    templates,
    zoo: base + '/',
    start: base + '/start',
    viewer: base + '/Zoo.html',
    chatgptSetup: base + '/start',
    standalone: base + '/Zoo.html',
    invite: base + '/',
    library: base + '/creators.json',
    gallery: base + '/creators.json',
    examples: galleryIds.map((id) => base + '/capi/' + id + '.js'),
  }
  // Only the host can distinguish returning to Zoo from an ordinary message.
  // A package contains the rule and gesture, with no startup hook or timer.
  const ability = template({ ...animal, id }, language)
  const prompt = {
    ...ability,
    event: ability.trigger,
    action: returnPrompt(language),
    gesture: 'window.capiGreeting(p, seconds) → {lift, tilt, joy, gazeX, gazeY}. 0 ≤ seconds < 3.',
  }
  const instructions = guides[language]
  const files = []
  function add(name, mimeType, text) {
    files.push({ name, mimeType, text, uri: base + '/capi/' + name })
  }
  add('zoo-prompt.md', 'text/markdown', guides.zh)
  add('zoo-prompt.en.md', 'text/markdown', guides.en)
  add('AGENTS.md', 'text/markdown', localGuide)
  add('CLAUDE.md', 'text/markdown', '@AGENTS.md\n')
  add('edit.mjs', 'text/javascript', editor)
  add('creators.json', 'application/json', json(creators.map(({ author, animal }) => ({ author, animal }))))
  add('animal.json', 'application/json', json(profile))
  add('templates.json', 'application/json', json(templates))
  for (const id of galleryIds) {
    const card = creators.find(({ author }) => author.handle === galleryHandle(id))
    add(id + '.js', 'text/javascript', edition([card.animal]))
  }
  add('mine.js', 'text/javascript', localAnimal(starterAnimal))
  add('subscriptions.js', 'text/javascript', localSubscriptions({ [id]: 'adopt' }))
  add('prompt.json', 'application/json', json(prompt))
  add('capi.js', 'text/javascript', capiSketch(animal))
  add('greeting.js', 'text/javascript', starter)
  add('index.html', 'text/html', capiPage())
  add('feed.xml', 'application/rss+xml', rss(feed))
  const manifest = {
    ...profile,
    personal,
    prompt,
    instructions,
    library: base + '/creators.json',
    directory: base + '/creators.json',
    libraryRSS: base + '/feed/library.xml',
    download: base + '/capi/capi.zip',
    files: {
      ...Object.fromEntries(files.map((f) => [f.name, f.uri])),
      'Zoo.html': personal.standalone,
      'p5.min.js': base + '/capi/p5.min.js',
      'artist.js': base + '/capi/artist.js',
      'directory.js': base + '/capi/directory.js',
    },
  }
  add('manifest.json', 'application/json', json(manifest))
  return { manifest, files, instructions }
}
