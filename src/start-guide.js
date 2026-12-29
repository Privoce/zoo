import { readFileSync } from 'node:fs'

const read = (name) => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8')
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

export function launchPages() {
  const guides = ['en', 'zh'].map((lang) => {
    return read('start.' + lang + '.md')
      .trim()
      .split(/\n+/)
      .map((line) => {
        const tag = line.startsWith('# ') ? 'h1' : line.startsWith('## ') ? 'h2' : 'p'
        const text = escape(line.replace(/^#{1,2} /, ''))
          .replace(/`([^`]+)`/g, '<code>$1</code>')
          .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        return '<' + tag + '>' + text + '</' + tag + '>'
      })
      .join('\n')
  })
  const guide = read('start.html')
    .replace('<!-- guide-en -->', () => guides[0])
    .replace('<!-- guide-zh -->', () => guides[1])
  // The source preview reads the build next door. Served and built pages
  // have the same scripts alongside index.html.
  const home = read('index.html').replaceAll('src="../dist/', 'src="./')
  return { guide, home }
}
