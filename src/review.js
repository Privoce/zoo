import { createRemoteJWKSet, jwtVerify } from 'jose'
import { z } from 'zod'

const issuer = 'https://token.actions.githubusercontent.com'
const audience = 'https://zoo-mcp-library.vercel.app/api/review'
const keys = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks'))
const repo = 'Privoce/zoo'
const ref = 'refs/heads/main'
const worker = repo + '/.github/workflows/submissions.yml@' + ref

// Checking only the organization or repo would also authorize other workflows,
// including unreviewed code executed for pull requests.
export async function authenticateWorker(token, jwks = keys) {
  const { payload } = await jwtVerify(token, jwks, {
    issuer,
    audience,
    algorithms: ['RS256'],
    requiredClaims: ['exp', 'iat', 'sub'],
    maxTokenAge: '10m',
  })
  return (
    payload.repository === repo &&
    payload.repository_id === '1512967698' &&
    payload.repository_owner_id === '67356158' &&
    payload.ref === ref &&
    payload.workflow_ref === worker &&
    (!payload.job_workflow_ref || payload.job_workflow_ref === worker) &&
    ['schedule', 'workflow_dispatch'].includes(payload.event_name)
  )
}

const operation = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('next') }),
  z.strictObject({
    action: z.literal('ack'),
    handle: z.string().regex(/^(?:zoo|link)-[a-f0-9]{16}$/),
    number: z.int().positive(),
  }),
])

export function reviewEndpoint(inbox, authenticate = authenticateWorker) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store')
    if (!inbox) return res.status(404).end()
    if (req.method !== 'POST') return res.status(405).end()
    const token = /^Bearer ([\w.-]{1,8192})$/.exec(req.headers.authorization || '')?.[1]
    if (!token || !(await authenticate(token).catch(() => false))) return res.status(403).end()
    const parsed = operation.safeParse(req.body)
    if (!parsed.success) return res.status(400).end()
    const { action, handle, number } = parsed.data
    try {
      if (action === 'next') return res.status(200).json({ card: await inbox.next() })
      const ok = await inbox.ack(handle, number)
      return res.status(ok ? 200 : 409).json({ ok })
    } catch {
      return res.status(503).end()
    }
  }
}
