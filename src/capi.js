import { readFileSync } from 'node:fs'
import { capiPage, capiSketch } from './capi-sketch.js'
import { creatorFeed, rss, template } from './library.js'
import { loadCatalog } from './catalog.js'
import { edition } from '../public/edition.js'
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
const session = readFileSync(new URL('./capi-session.mjs', import.meta.url), 'utf8')
const starter = `// Local p5 behaviour. This is the only file the subscriber's AI needs to adapt.
// seconds runs from 0 to 3. Lift is a fraction of body height. Tilt uses radians.
window.capiGreeting = function (p, seconds) {
  const wave = p.sin(p.PI * seconds / 3)
  const nod = wave * p.sin(seconds * 4.4)
  return { lift: 0.08 * nod * nod, tilt: 0.15 * nod, joy: wave, gazeX: 0, gazeY: -0.4 * nod }
}
`
const json = (data) => JSON.stringify(data, null, 2) + '\n'

export function capiPack(base, creators = loadCatalog(), language = 'en') {
  const { author, animal, posts } = creators.find((card) => card.author.handle === 'suhan1996')
  const id = 'creator_suhan1996'
  const feed = creatorFeed({ ...animal, id, author, posts }, base)
  const profile = { id, animal, author, rss: feed.author.feed }
  const personal = {
    starter: starterAnimal,
    local: {
      guide: 'AGENTS.md',
      check: 'node --version',
      nodeMajor: 24,
      fallback: 'Zoo.html',
      start: 'node launch.mjs',
      stop: 'node launch.mjs --stop',
      foreground: 'node run.mjs --offline',
      inspect: 'node edit.mjs show',
      preview: 'node edit.mjs preview http://127.0.0.1:PORT/',
    },
    templates,
    zoo: base + '/',
    start: base + '/start',
    viewer: base + '/viewer.html',
    chatgptSetup: base + '/viewer.html?chatgpt',
    standalone: base + '/Zoo.html',
    invite: base + '/viewer.html?invite',
    library: base + '/viewer.html?library',
    gallery: base + '/viewer.html?gallery',
    examples: galleryIds.map((id) => base + '/capi/' + id + '.js'),
  }
  const prompt = {
    prompt: template(animal, language).prompt,
    event: 'new_conversation',
    minimumGapSeconds: 3600,
    action:
      language === 'en'
        ? 'Use the local AI to edit only the p5 greeting in greeting.js. Open index.html#greet once. Keep Capybara’s name and appearance. Never upload files, timestamps or conversations.'
        : '由用户的 AI 在本地修改 greeting.js 中的 p5 动作，打开 index.html#greet 问好一次。只改变动作，保持 Capybara 的名字和外观。不要上传对话、时间或文件。',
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
  add('session.mjs', 'text/javascript', session)
  add(
    'hooks.json',
    'application/json',
    json({
      hooks: {
        SessionStart: [
          {
            matcher: '^startup$',
            hooks: [{ type: 'command', command: 'node "/absolute/path/to/capi/session.mjs"', timeout: 5 }],
          },
        ],
      },
    }),
  )
  const manifest = {
    ...profile,
    personal,
    prompt,
    instructions,
    library: base + '/viewer.html?library',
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
