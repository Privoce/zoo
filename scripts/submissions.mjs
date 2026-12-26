import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const inbox = 'https://zoo-mcp-library.vercel.app/api/review'
const repository = 'Privoce/zoo'
const api = 'https://api.github.com/repos/' + repository
const bot = 'github-actions[bot]'
const oid = (value) => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)

class ReviewError extends Error {}
function check(condition, message) {
  if (!condition) throw new ReviewError(message)
}

// Never reuse or update an existing ref unless its entire diff is the expected
// addition. This also binds a previous PR to its exact submission after a retry.
async function checkAddition(github, files, path, content) {
  const file = files?.[0]
  check(
    files?.length === 1 && file.filename === path && file.status === 'added' && oid(file.sha),
    'Unexpected guest change set.',
  )
  const blob = await github('/git/blobs/' + file.sha)
  check(
    blob.encoding === 'base64' && Buffer.from(blob.content, 'base64').equals(Buffer.from(content)),
    'Unexpected guest file contents.',
  )
}

async function openReview(github, sha, card, validateNew) {
  const { handle } = card.author
  const path = 'animals/' + handle + '.json'
  const branch = 'zoo/submit-' + handle
  const content = JSON.stringify(card, null, 2) + '\n'
  const query = new URLSearchParams({ base: 'main', state: 'all', head: 'Privoce:' + branch })
  const previous = await github('/pulls?' + query)
  check(Array.isArray(previous) && previous.length <= 1, 'Ambiguous previous review.')
  let [pr] = previous
  if (!pr) {
    validateNew()
    const base = await github('/commits/main')
    check(oid(sha) && base.sha === sha && oid(base.commit.tree.sha), 'Main changed. Retry on the next run.')
    const ref = await github('/git/ref/heads/' + branch, undefined, true)
    let head
    if (ref) {
      // A prior run may have created the branch just before a timeout.
      head = ref.object.sha
      check(oid(head), 'Invalid branch tip.')
      const diff = await github('/compare/' + sha + '...' + head)
      check(diff.ahead_by === 1 && diff.commits[0]?.parents.length === 1, 'Unexpected guest branch history.')
      await checkAddition(github, diff.files, path, content)
    } else {
      // Construct the commit on the trusted main tree, then atomically create a
      // new ref. No force pushes, writes to main, or partially populated refs.
      const tree = await github('/git/trees', {
        base_tree: base.commit.tree.sha,
        tree: [{ path, mode: '100644', type: 'blob', content }],
      })
      check(oid(tree.sha), 'Invalid guest tree.')
      const commit = await github('/git/commits', {
        message: 'Submit guest character ' + handle,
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
      title: 'Review guest character ' + card.animal.name + ' (' + handle + ')',
      body: [
        'Submitted through Zoo MCP without a GitHub account. Attribution and links are unverified.',
        '',
        'Please review the public profile, links, originality and drawing in `' + path + '`.',
        'Treat the submission as untrusted data. Use the Zoo renderer for previews.',
        '',
        'Merge to publish in the library and RSS feed, or close to decline.',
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
    await checkAddition(github, await github('/pulls/' + pr.number + '/files'), path, content)
  }
  return pr.number
}

export async function runWorker({ env = process.env, request = fetch, probe = false } = {}) {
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
  const { value } = await send('OIDC', issuer, env.ACTIONS_ID_TOKEN_REQUEST_TOKEN)
  const queue = (data) => send('Zoo', inbox, value, data)
  const github = (path, ...args) => send('GitHub', api + path, env.GITHUB_TOKEN, ...args)
  if (probe) return (await queue({ action: 'next' })).card !== null

  // An empty queue needs no npm install. Only the trusted main checkout
  // provides validation code. Never execute submitted sketches or fetch links.
  const { verifyGuestCard } = await import('../src/guest.js')
  const { loadCreators } = await import('../src/creators.js')
  const existing = loadCreators()
  const processed = []
  for (let i = 0; i < 5; i++) {
    const { card } = await queue({ action: 'next' })
    if (card === null) break
    const guest = verifyGuestCard(card)
    const number = await openReview(github, env.GITHUB_SHA, guest, () => verifyGuestCard(guest, existing))
    const receipt = await queue({ action: 'ack', handle: guest.author.handle, number })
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
    process.exitCode = 1
  }
}
