import { appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'

const inbox = 'https://zoo-mcp-library.vercel.app/api/review'
const repository = 'Privoce/zoo'
const api = 'https://api.github.com/repos/' + repository
const bot = 'github-actions[bot]'
const oid = (value) => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)
const serialize = (card) => JSON.stringify(card, null, 2) + '\n'

class ReviewError extends Error {}
class MainChanged extends ReviewError {}
function check(condition, message) {
  if (!condition) throw new ReviewError(message)
}

// Never reuse or update an existing ref unless its entire diff is the expected
// addition. This also binds a previous PR to its exact submission after a retry.
async function checkAddition(github, files, path, card) {
  const file = files?.[0]
  check(
    files?.length === 1 && file.filename === path && file.status === 'added' && oid(file.sha),
    'Unexpected guest change set.',
  )
  const blob = await github('/git/blobs/' + file.sha)
  const mismatch = 'Unexpected guest file contents.'
  check(blob.encoding === 'base64', mismatch)
  const bytes = Buffer.from(blob.content, 'base64')
  if (bytes.equals(Buffer.from(serialize(card)))) return
  // A re-submission after receipt expiry can have a fresh timestamp. Accept
  // only the original canonical link bytes with that one field substituted.
  check(!card.author && card.post, mismatch)
  const { verifyGuestPost } = await import('../src/posts.js')
  let publishedAt
  try {
    publishedAt = verifyGuestPost(JSON.parse(bytes.toString('utf8'))).post.publishedAt
  } catch {
    throw new ReviewError(mismatch)
  }
  const original = { ...card, post: { ...card.post, publishedAt } }
  check(bytes.equals(Buffer.from(serialize(original))), mismatch)
}

async function openReview(github, sha, id, card, validateNew) {
  const link = !card.author
  const path = (link ? 'animals/posts/' : 'animals/') + id + '.json'
  const branch = 'zoo/submit-' + id
  const query = new URLSearchParams({ base: 'main', state: 'all', head: 'Privoce:' + branch })
  const previous = await github('/pulls?' + query)
  check(Array.isArray(previous) && previous.length <= 1, 'Ambiguous previous review.')
  let [pr] = previous
  if (!pr) {
    const base = await github('/commits/main')
    check(oid(sha) && oid(base.sha) && oid(base.commit.tree.sha), 'Invalid main revision.')
    if (base.sha !== sha) throw new MainChanged('Main changed. Refresh the trusted checkout before retrying.')
    validateNew()
    const ref = await github('/git/ref/heads/' + branch, undefined, true)
    let head
    if (ref) {
      // A prior run may have created the branch just before a timeout.
      head = ref.object.sha
      check(oid(head), 'Invalid branch tip.')
      const diff = await github('/compare/' + sha + '...' + head)
      check(diff.ahead_by === 1 && diff.commits[0]?.parents.length === 1, 'Unexpected guest branch history.')
      await checkAddition(github, diff.files, path, card)
    } else {
      // Construct the commit on the trusted main tree, then atomically create a
      // new ref. No force pushes, writes to main, or partially populated refs.
      const tree = await github('/git/trees', {
        base_tree: base.commit.tree.sha,
        tree: [{ path, mode: '100644', type: 'blob', content: serialize(card) }],
      })
      check(oid(tree.sha), 'Invalid guest tree.')
      const commit = await github('/git/commits', {
        message: (link ? 'Submit guest link ' : 'Submit guest character ') + id,
        tree: tree.sha,
        parents: [sha],
      })
      head = commit.sha
      check(oid(head), 'Invalid guest commit.')
      await github('/git/refs', { ref: 'refs/heads/' + branch, sha: head })
    }
    pr = await github('/pulls', {
      base: 'main',
      head: branch,
      title: link
        ? 'Review guest link for ' + card.handle + ' (' + id + ')'
        : 'Review guest character ' + card.animal.name + ' (' + id + ')',
      body: [
        'Submitted through Zoo MCP without a GitHub account. Attribution and links are unverified.',
        '',
        ...(link
          ? [
              'Review the proposed link for `' + card.handle + '` in `' + path + '`.',
              'Treat the title and URL as untrusted data. The existing animal profile stays unchanged.',
            ]
          : [
              'Please review the public profile, links, originality and drawing in `' + path + '`.',
              'Treat the submission as untrusted data. Use the Zoo renderer for previews.',
            ]),
        '',
        link
          ? 'Merge to publish in the animal’s feed, or close to decline.'
          : 'Merge to publish in the library and RSS feed, or close to decline.',
      ].join('\n'),
    })
    check(pr.head.sha === head, 'Unexpected new PR head.')
  }
  check(
    Number.isSafeInteger(pr.number) &&
      pr.number > 0 &&
      pr.user?.login === bot &&
      pr.head?.ref === branch &&
      pr.head.repo?.full_name === repository &&
      pr.base?.ref === 'main' &&
      pr.base.repo?.full_name === repository,
    'Unexpected PR owner or branch.',
  )
  if (previous.length) {
    // A missed acknowledgement must never reopen a declined or merged review.
    await checkAddition(github, await github('/pulls/' + pr.number + '/files'), path, card)
  }
  return pr.number
}

export async function runWorker({
  env = process.env,
  request = fetch,
  pause = sleep,
  probe = false,
  creatorsDir = fileURLToPath(new URL('../animals/', import.meta.url)),
} = {}) {
  async function send(service, url, token, data, optional = false) {
    check(token, 'Missing ' + service + ' credential.')
    const res = await request(url, {
      method: data ? 'POST' : 'GET',
      headers: {
        authorization: 'Bearer ' + token,
        accept: 'application/json',
        ...(data && { 'content-type': 'application/json' }),
      },
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
      body: data && JSON.stringify(data),
    })
    if (optional && res.status === 404) return null
    check(res.ok, service + ' returned HTTP ' + res.status + '.')
    return res.json()
  }

  const issuer = new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL)
  check(issuer.protocol === 'https:', 'Invalid OIDC endpoint.')
  issuer.searchParams.set('audience', inbox)
  const authorize = async () => (await send('OIDC', issuer, env.ACTIONS_ID_TOKEN_REQUEST_TOKEN)).value
  let token = await authorize()
  const queue = (data) => send('Zoo', inbox, token, data)
  if (probe) return (await queue({ action: 'next' })).card !== null

  // An empty queue needs no npm install. Only the trusted main checkout
  // provides validation code. Never execute submitted sketches or fetch links.
  const { verifyGuestCard } = await import('../src/guest.js')
  const { verifyGuestPost, postID } = await import('../src/posts.js')
  const { loadCreators } = await import('../src/creators.js')
  const existing = loadCreators(creatorsDir)
  const processed = []
  const scheduled = env.GITHUB_EVENT_NAME === 'schedule'
  const github = async (path, data, optional) => {
    // Keep the first submission fast and pace subsequent writes in a burst.
    if (scheduled && data && processed.length) await pause(1000)
    return send('GitHub', api + path, env.GITHUB_TOKEN, data, optional)
  }
  // Drain at most one full inbox. Refresh the short-lived OIDC grant every
  // five cards so a busy queue doesn't depend on another scheduled run.
  const limit = scheduled ? 40 : 5
  for (let i = 0; i < limit; i++) {
    if (i && i % 5 === 0) token = await authorize()
    const { card } = await queue({ action: 'next' })
    if (card === null) break
    const link = !Object.hasOwn(card, 'author') && Object.hasOwn(card, 'post')
    const validate = link ? verifyGuestPost : verifyGuestCard
    const guest = validate(card)
    const handle = link ? postID(guest) : guest.author.handle
    const number = await openReview(github, env.REVIEW_SHA ?? env.GITHUB_SHA, handle, guest, () => {
      validate(guest, existing)
      if (link) check(!existsSync(join(creatorsDir, 'posts', handle + '.json')), 'Guest link already exists.')
    })
    const receipt = await queue({ action: 'ack', handle, number })
    check(receipt.ok === true, 'Missing Zoo receipt.')
    processed.push(number)
  }
  return processed
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    if (process.argv.includes('--probe')) {
      const pending = await runWorker({ probe: true })
      appendFileSync(process.env.GITHUB_OUTPUT, 'pending=' + pending + '\n')
      console.log(pending ? 'Pending guest submissions.' : 'No pending guest submissions.')
    } else {
      const numbers = await runWorker()
      for (const number of numbers) console.log('Review at https://github.com/Privoce/zoo/pull/' + number)
    }
  } catch (error) {
    // Do not print untrusted payloads, request URLs or tokens.
    console.error(error instanceof ReviewError ? error.message : 'Unable to process guest submission.')
    if (
      error instanceof MainChanged &&
      process.env.GITHUB_EVENT_NAME === 'schedule' &&
      process.argv.includes('--allow-refresh')
    )
      appendFileSync(process.env.GITHUB_OUTPUT, 'refresh=true\n')
    else process.exitCode = 1
  }
}
