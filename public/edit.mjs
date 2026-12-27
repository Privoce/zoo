// The extracted kit includes its own parser, templates and drawing validator.
// Read mine.js as JSON data. Never import or evaluate a user's JS file.
import { createHash } from 'node:crypto'
import { constants, readFileSync } from 'node:fs'
import { designURL, readDesign, validateDesign } from './design.js'

const usage = `node edit.mjs show
node edit.mjs preview http://127.0.0.1:PORT/ < changes.json
Supply only the fields to change as a JSON object on stdin. The preview never writes files.
Open its URL in this folder's running Zoo and choose Save there.`

function currentAnimal() {
  const source = readFileSync(new URL('./mine.js', import.meta.url), {
    encoding: 'utf8',
    flag: constants.O_RDONLY | constants.O_NOFOLLOW,
  })
  const match = source.match(/^(?:\s*\/\/[^\n]*\n)*\s*window\.zooPet\s*=\s*(\{[\s\S]*\})\s*;?\s*$/)
  if (!match) throw Error('Expected window.zooPet = { ... } in mine.js. No changes made.')
  const animal = validateDesign(JSON.parse(match[1]))
  if (!animal.name || !animal.species || !animal.color) throw Error('Incomplete animal in mine.js.')
  return { animal, revision: createHash('sha256').update(source).digest('hex') }
}

async function main([command, address, ...extra]) {
  if (command === '--help') return usage
  if (command === 'show' && !address) return JSON.stringify(currentAnimal().animal)
  if (command !== 'preview' || extra.length || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/?$/.test(address))
    throw Error(usage)
  const origin = new URL(address).origin
  const { revision } = currentAnimal()
  if (process.stdin.isTTY) throw Error(usage)
  const patch = validateDesign(JSON.parse(readFileSync(0, 'utf8')))
  // Check the local viewer is serving the expected file without sending it
  // the draft. Keep the draft and file revision in the fragment only.
  const response = await fetch(origin + '/mine.js', { redirect: 'error', signal: AbortSignal.timeout(2500) })
  await response.body?.cancel()
  if (!response.ok || response.headers.get('etag') !== '"' + revision + '"')
    throw Error('This viewer has a different mine.js. Check the folder and rerun show.')
  const url = new URL(designURL(origin, patch))
  url.search = '?offline=1'
  url.hash += '&revision=' + revision
  readDesign(url.hash, '"' + revision + '"')
  return url.href
}

try {
  console.log(await main(process.argv.slice(2)))
} catch (error) {
  console.error(
    error.message === 'fetch failed' ? 'Run node run.mjs --offline and use its printed address.' : error.message,
  )
  process.exitCode = 1
}
