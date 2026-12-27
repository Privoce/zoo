import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import * as blob from '@vercel/blob'
import { isGuestHandle, verifyGuestCard } from './guest.js'
import { isPostId, postID, verifyGuestPost } from './posts.js'

const pendingID = (card) => card.author?.handle ?? postID(card)
const digest = (key) => createHash('sha256').update(key).digest()

const key = 'submissions/v1/inbox.json'
const maxPending = 40
const windowMs = 15 * 60 * 1000

// Production and the trusted Actions job share one small, private FIFO. No
// browser, preview deployment or contributor receives a storage credential.
export function privateStorage({ get, put } = blob) {
  return {
    async read() {
      // A compressed response carries a weak ETag. Blob conditional writes
      // require the exact revision of the stored bytes even for large drawings.
      const result = await get(key, {
        access: 'private',
        useCache: false,
        headers: { 'accept-encoding': 'identity' },
      })
      if (!result) return null
      if (result.statusCode !== 200 || !result.blob.etag || result.blob.etag.startsWith('W/'))
        throw Error('Missing inbox revision')
      return { state: await new Response(result.stream).json(), etag: result.blob.etag }
    },
    async save(state, etag) {
      try {
        await put(key, JSON.stringify(state), {
          access: 'private',
          contentType: 'application/json',
          addRandomSuffix: false,
          ...(etag ? { ifMatch: etag } : { allowOverwrite: false }),
        })
        return true
      } catch (error) {
        // A very first write may also race another create. Re-read the winner.
        if (error instanceof blob.BlobPreconditionFailedError || (!etag && (await this.read()))) return false
        throw error
      }
    },
  }
}

export function productionInbox() {
  if (process.env.VERCEL_ENV === 'production' && process.env.BLOB_READ_WRITE_TOKEN)
    return createInbox(privateStorage(), Date.now, fetch)
}

// An acknowledgment proves delivery, not a decision. Only look up the public
// number recorded by the worker. No request data or credentials leave Zoo.
async function reviewState(request, { handle, number }) {
  if (!request || !Number.isSafeInteger(number) || number < 1) return 'received'
  const repo = 'Privoce/zoo'
  try {
    const response = await request('https://api.github.com/repos/' + repo + '/pulls/' + number, {
      headers: { 'User-Agent': 'Zoo-Library' },
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    })
    if (!response.ok) return 'received'
    const review = await response.json()
    if (
      review.number !== number ||
      review.user?.login !== 'github-actions[bot]' ||
      review.head?.ref !== 'zoo/submit-' + handle ||
      review.head?.repo?.full_name !== repo ||
      review.base?.ref !== 'main' ||
      review.base?.repo?.full_name !== repo
    )
      return 'received'
    if (review.state === 'open' && review.merged === false) return 'in_review'
    if (review.state === 'closed' && typeof review.merged === 'boolean')
      return review.merged ? 'approved' : 'closed'
  } catch {
    // The submission is still on record if the public status is unavailable.
  }
  return 'received'
}

// The network address never goes into the queue. Rotate the salt and discard
// the previous window's counters on the next write. Duplicate retries are free.
function admit(state, address, now) {
  const day = Math.floor(now / 86400000)
  const bucket = Math.floor(now / windowMs)
  if (state.day !== day) {
    state.day = day
    state.count = 0
  }
  if (state.bucket !== bucket) {
    state.bucket = bucket
    state.salt = randomUUID()
    state.networks = {}
  }
  const id = createHash('sha256')
    .update(state.salt + ':' + address)
    .digest('hex')
  if (state.count >= 40 || state.pending.length >= maxPending || state.networks[id] >= 4) return false
  state.count++
  state.networks[id] = (state.networks[id] || 0) + 1
  return true
}

export function createInbox(store = privateStorage(), clock = Date.now, request) {
  // Reapply each change to the latest revision on a concurrent write. Never
  // report a successful submission before the conditional save has succeeded.
  async function update(change) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const record = await store.read()
      const state = record?.state ?? { pending: [], receipts: [] }
      const { value, write } = change(state)
      if (!write || (await store.save(state, record?.etag))) return value
    }
    throw Error('Busy inbox')
  }
  function enqueue(card, address, feedKey) {
    const handle = pendingID(card)
    const link = isPostId(handle)
    return update((state) => {
      if (link) {
        // Replays of a public card never grant the right to post on its feed.
        const saved = state.owners?.[card.handle]
        if (!saved || typeof feedKey !== 'string' || !timingSafeEqual(digest(feedKey), Buffer.from(saved, 'hex')))
          return { value: { state: 'unauthorized' } }
      }
      if (state.receipts.some((r) => r.handle === handle)) return { value: { state: 'review', handle } }
      const value = { state: 'queued', handle }
      if (state.pending.some((c) => pendingID(c) === handle)) return { value }
      if (!admit(state, address, clock())) return { value: { state: 'limited' } }
      if (!link && !state.owners?.[handle]) {
        // Only the first successful insert receives the private receipt. Keep
        // the verifier separate from public drafts, worker requests and PRs.
        value.feedKey = 'zoo_feed_' + randomBytes(32).toString('base64url')
        state.owners ??= {}
        state.owners[handle] = digest(value.feedKey).toString('hex')
      }
      state.pending.push(card)
      return { value, write: true }
    })
  }
  return {
    submit(input, address) {
      return enqueue(verifyGuestCard(input), address)
    },
    share(input, address, feedKey) {
      return enqueue(verifyGuestPost(input), address, feedKey)
    },
    async status(handle) {
      if (!isGuestHandle(handle)) return 'unknown'
      const record = await store.read()
      if (!record) return 'unknown'
      const { pending, receipts } = record.state
      if (pending.some((card) => card.author?.handle === handle)) return 'queued'
      const receipt = receipts.find((item) => item.handle === handle)
      return receipt ? reviewState(request, receipt) : 'unknown'
    },
    async next() {
      const record = await store.read()
      return record?.state.pending[0] ?? null
    },
    ack(handle, number) {
      if ((!isGuestHandle(handle) && !isPostId(handle)) || !Number.isSafeInteger(number) || number < 1)
        throw Error('Bad receipt')
      return update((state) => {
        const receipt = state.receipts.find((r) => r.handle === handle)
        if (receipt) return { value: receipt.number === number }
        if (!state.pending.length || pendingID(state.pending[0]) !== handle) return { value: false }
        state.pending.shift()
        // Only the generated handle and the public PR number remain. The
        // worker also checks closed PRs before creating any branch.
        state.receipts = [{ handle, number }, ...state.receipts.slice(0, 511)]
        return { value: true, write: true }
      })
    },
  }
}
