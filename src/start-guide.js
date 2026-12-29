import { readFileSync } from 'node:fs'

// A reader that only accepts HTML should get the same setup steps and
// editable example in one response. Render the example as text, never code.
const read = (name) => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8')
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

export function launchPages() {
  const guides = ['en', 'zh'].map((lang) => {
    const source = read('start.' + lang + '.md')
    const [steps, example] = source.split('```html\n')
    if (!example?.endsWith('\n```\n')) throw Error('Missing Zoo HTML example')
    const instructions = steps.split('<!-- prettier-ignore -->')[0].trim()
    const html = instructions
      .split(/\n+/)
      .map((line) => {
        const tag = line.startsWith('# ') ? 'h1' : line.startsWith('## ') ? 'h2' : 'p'
        const text = escape(line.replace(/^#{1,2} /, ''))
          .replace(/`([^`]+)`/g, '<code>$1</code>')
          .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        return '<' + tag + '>' + text + '</' + tag + '>'
      })
      .join('\n')
    return { html, example: example.slice(0, -5) }
  })
  if (guides[0].example !== guides[1].example) throw Error('Mismatched Zoo examples')
  const example = escape(guides[0].example)
  const guide = read('start.html')
    .replace('<!-- guide-en -->', () => guides[0].html)
    .replace('<!-- guide-zh -->', () => guides[1].html)
    .replace('<!-- preview -->', () => example)
  // The source preview reads the build next door. Served and built pages
  // have the same scripts alongside index.html.
  const home = read('index.html')
    .replaceAll('src="../dist/', 'src="./')
    .replace('<!-- preview -->', () => example)
  return { guide, home }
}
