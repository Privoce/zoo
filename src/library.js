import { site } from '../public/origins.js'
export { template } from '../public/abilities.js'

const escape = (value) =>
  String(value).replace(
    /[&<>"'\r]/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;', '\r': '&#13;' })[ch],
  )
const guid = (author, post) => (typeof post.id === 'string' ? post.id : author.id + ':' + post.id)
export function rss({ author, posts, ability }) {
  const sketch = author.sketch ? '<zoo:sketch>' + escape(author.sketch) + '</zoo:sketch>\n' : ''
  const items = posts
    .map(
      (p) =>
        `<item><guid isPermaLink="false">zoo:${escape(guid(author, p))}</guid><title>${escape(p.title)}</title><link>${escape(p.url)}</link><description>${escape(p.domain)}</description><category>${p.category}</category><pubDate>${new Date(p.at).toUTCString()}</pubDate></item>`,
    )
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:zoo="urn:zoo:animal"><channel><title>${escape(author.name)} · Zoo</title><link>${escape(author.feed)}</link><description>Public links from ${escape(author.name)}</description><zoo:animal id="${author.id}" name="${escape(author.name)}" species="${author.species}" color="${author.color}" />
${sketch}${ability ? '<zoo:ability>' + escape(JSON.stringify(ability)) + '</zoo:ability>' : ''}
${items}</channel></rss>`
}

function newestFirst(a, b) {
  return b.at - a.at || String(b.id).localeCompare(String(a.id), 'en', { numeric: true })
}

function publicAnimal(pet, base) {
  const { id, name, species, color, author } = pet
  return {
    id,
    ...(author ? { author } : {}),
    name,
    species,
    color,
    feed: base + '/feed/' + id + '.xml',
    json: base + '/feed/' + id + '.json',
    mcp: id === 'creator_suhan1996' ? base + '/mcp/capi' : base + '/mcp/' + id,
  }
}

export function creatorFeed(card, base) {
  const author = publicAnimal(card, base)
  // IDs are local to one reviewed file. Namespace them so a combined
  // reader cannot open a different creator's or a SQLite post.
  const posts = (card.posts ?? []).map((item) => ({
    id: card.id + ':' + item.id,
    at: Date.parse(item.publishedAt),
    author,
    url: item.url,
    title: item.title,
    category: item.category,
    domain: new URL(item.url).host,
  }))
  return {
    // A sketch belongs to the channel. Avoid copying its source into every post.
    author: card.sketch && card.id !== 'creator_suhan1996' ? { ...author, sketch: card.sketch } : author,
    posts: posts.sort(newestFirst),
    ...(card.ability && card.id !== 'creator_suhan1996' ? { ability: card.ability } : {}),
  }
}

// The registry is an RSS channel too, so installed copies discover newly merged cards.
// Only public identity fields go here. Posts stay on each author's individual feed.
export function directoryRss(directory, base = site) {
  const rows = directory.map(({ author, animal }) => {
    const url = base + '/@' + author.handle
    return (
      '<item><guid isPermaLink="true">' +
      escape(url) +
      '</guid><title>' +
      escape(animal.name) +
      '</title><link>' +
      escape(url) +
      '</link><zoo:profile handle="' +
      escape(author.handle) +
      '">' +
      escape(JSON.stringify({ author, animal })) +
      '</zoo:profile></item>'
    )
  })
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:zoo="urn:zoo:animal"><channel><title>Zoo Library</title><link>' +
    escape(base) +
    '</link><description>Zoo</description><zoo:directory />\n' +
    rows.join('\n') +
    '</channel></rss>'
  )
}
