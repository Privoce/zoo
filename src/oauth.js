import express from 'express'
import { createHash, randomBytes } from 'node:crypto'
import { mcpAuthMetadataRouter } from '@modelcontextprotocol/sdk/server/auth/router.js'
import { OAuthClientMetadataSchema } from '@modelcontextprotocol/sdk/shared/auth.js'
import { z } from 'zod'

const minute = 60_000,
  day = 1440 * minute
const scope = 'zoo:write'
const opaque = () => randomBytes(32).toString('base64url')
const hash = (value) => createHash('sha256').update(value).digest('base64url')
const identifier = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
// Some Codex builds include a server-specific callback ID. Do not
// accept credentials, query strings, fragments, encoded hosts or other paths.
const callback = z
  .string()
  .regex(/^http:\/\/(?:127\.0\.0\.1|localhost):[1-9]\d{0,4}\/callback(?:\/[A-Za-z0-9_-]{1,128})?$/)
  .refine((s) => URL.parse(s)?.href === s)
const registration = OAuthClientMetadataSchema.extend({
  redirect_uris: z.tuple([callback]),
  token_endpoint_auth_method: z.literal('none').optional(),
  grant_types: z
    .array(z.enum(['authorization_code', 'refresh_token']))
    .refine((types) => types.includes('authorization_code'))
    .optional(),
  response_types: z.tuple([z.literal('code')]).optional(),
  scope: z.literal(scope).optional(),
})
const authorize = z.object({
  client_id: identifier,
  redirect_uri: callback,
  response_type: z.literal('code'),
  code_challenge_method: z.literal('S256'),
  code_challenge: identifier,
  state: z
    .string()
    .min(1)
    .max(512)
    .regex(/^[\x20-\x7e]+$/),
  resource: z.string().optional(),
  scope: z.string().optional(),
})
const consent = z.strictObject({ request: identifier, allow: z.boolean() })
const exchange = z.discriminatedUnion('grant_type', [
  z.object({
    grant_type: z.literal('authorization_code'),
    code: identifier,
    redirect_uri: callback,
    code_verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/),
  }),
  z.object({ grant_type: z.literal('refresh_token'), refresh_token: identifier }),
])
const reject = (res, error = 'invalid_request') => res.status(400).json({ error })

export function installOAuth(app, { db, origin, webAuth, limit = () => {}, now = Date.now }) {
  const resource = origin + '/mcp'
  app.use(
    mcpAuthMetadataRouter({
      resourceServerUrl: new URL(resource),
      resourceName: 'Zoo',
      scopesSupported: [scope],
      oauthMetadata: {
        issuer: origin,
        authorization_endpoint: origin + '/authorize',
        token_endpoint: origin + '/token',
        registration_endpoint: origin + '/register',
        revocation_endpoint: origin + '/revoke',
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        code_challenge_methods_supported: ['S256'],
        scopes_supported: [scope],
        authorization_response_iss_parameter_supported: true,
        token_endpoint_auth_methods_supported: ['none'],
        revocation_endpoint_auth_methods_supported: ['none'],
      },
    }),
  )
  app.get('/.well-known/oauth-protected-resource', (_, res) =>
    res.json({
      resource,
      authorization_servers: [origin],
      scopes_supported: [scope],
      resource_name: 'Zoo',
    }),
  )

  // One row progresses from pending request to approved code to connection.
  // Every transition consumes the previous credential in a single SQL write.
  db.exec(`
    CREATE TABLE IF NOT EXISTS oauth_clients (
      id TEXT PRIMARY KEY, issuer TEXT, callback TEXT, created INTEGER);
    CREATE TABLE IF NOT EXISTS oauth_grants (
      id TEXT PRIMARY KEY, client TEXT REFERENCES oauth_clients(id), challenge TEXT, state TEXT,
      owner TEXT REFERENCES users(id), expires INTEGER, code TEXT UNIQUE,
      access TEXT UNIQUE, accessUntil INTEGER, refresh TEXT UNIQUE);
    CREATE INDEX IF NOT EXISTS oauth_client ON oauth_grants(client);
    CREATE TABLE IF NOT EXISTS oauth_spent (
      digest TEXT PRIMARY KEY, connection TEXT REFERENCES oauth_grants(id) ON DELETE CASCADE);
    CREATE TRIGGER IF NOT EXISTS oauth_rotate AFTER UPDATE OF refresh ON oauth_grants
      WHEN OLD.refresh IS NOT NULL BEGIN
        INSERT INTO oauth_spent VALUES(OLD.refresh,OLD.id);
      END;
    CREATE TRIGGER IF NOT EXISTS oauth_reset AFTER UPDATE OF mcp ON users BEGIN
      DELETE FROM oauth_grants WHERE owner=NEW.id;
    END;
  `)
  const run = (sql, ...args) => db.prepare(sql).run(...args)
  const one = (sql, ...args) => db.prepare(sql).get(...args)
  const client = (id) => one('SELECT * FROM oauth_clients WHERE id=? AND issuer=?', id, origin)
  const json = express.json({ limit: '8kb', inflate: false })
  const form = express.urlencoded({ extended: false, inflate: false, limit: '8kb', parameterLimit: 20 })
  app.use(
    ['/register', '/authorize', '/api/approve', '/api/disconnect', '/token', '/revoke'],
    (req, res, next) => {
      res.set('Cache-Control', 'no-store')
      limit('oauth:' + req.baseUrl + ':' + req.ip, req.baseUrl === '/register' ? 30 : 120)
      next()
    },
  )

  app.post('/register', json, (req, res) => {
    const parsed = registration.safeParse(req.body)
    if (!parsed.success) return reject(res, 'invalid_client_metadata')
    const { redirect_uris } = parsed.data
    const id = opaque(),
      t = now()
    run('DELETE FROM oauth_grants WHERE expires<=?', t)
    run(
      'DELETE FROM oauth_clients WHERE created<? AND NOT EXISTS (SELECT 1 FROM oauth_grants WHERE client=oauth_clients.id)',
      t - day,
    )
    run('INSERT INTO oauth_clients VALUES(?,?,?,?)', id, origin, redirect_uris[0], t)
    res.status(201).json({
      client_id: id,
      client_id_issued_at: Math.floor(t / 1000),
      redirect_uris,
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      scope,
    })
  })

  app.get('/authorize', (req, res) => {
    const parsed = authorize.safeParse(req.query)
    if (!parsed.success) return reject(res)
    const a = parsed.data
    if (client(a.client_id)?.callback !== a.redirect_uri) return reject(res, 'invalid_client')
    if (a.resource !== undefined && a.resource !== resource) return reject(res, 'invalid_target')
    if (a.scope !== undefined && a.scope !== scope) return reject(res, 'invalid_scope')
    const request = opaque()
    run('DELETE FROM oauth_grants WHERE expires<=?', now())
    run(
      'INSERT INTO oauth_grants(id,client,challenge,state,expires) VALUES(?,?,?,?,?)',
      hash(request),
      a.client_id,
      a.code_challenge,
      a.state,
      now() + 5 * minute,
    )
    res
      .status(302)
      .location('/#authorize=' + request)
      .end()
  })

  app.post('/api/approve', webAuth, json, (req, res) => {
    const parsed = consent.safeParse(req.body)
    if (!parsed.success) return reject(res)
    const { request, allow } = parsed.data,
      code = opaque(),
      t = now()
    const where =
      ' WHERE id=? AND owner IS NULL AND expires>? AND client IN (SELECT id FROM oauth_clients WHERE issuer=?) RETURNING state,client'
    const row = allow
      ? one(
          'UPDATE oauth_grants SET owner=?,code=?,expires=?' + where,
          req.userId,
          hash(code),
          t + minute,
          hash(request),
          t,
          origin,
        )
      : one('DELETE FROM oauth_grants' + where, hash(request), t, origin)
    if (!row) return res.status(400).json({ error: '连接请求已失效，请从 Codex 重新连接。' })
    const redirect = new URL(client(row.client).callback)
    if (allow) redirect.searchParams.set('code', code)
    else redirect.searchParams.set('error', 'access_denied')
    redirect.searchParams.set('state', row.state)
    redirect.searchParams.set('iss', origin)
    res.json({ redirect: redirect.href })
  })
  app.post('/api/disconnect', webAuth, json, (req, res) => {
    if (!z.strictObject({}).safeParse(req.body).success) return reject(res)
    run('DELETE FROM oauth_grants WHERE owner=?', req.userId)
    res.json({ disconnected: true })
  })

  app.post('/token', form, (req, res) => {
    const body = req.body
    if (!identifier.safeParse(body?.client_id).success || body.client_secret)
      return reject(res, 'invalid_client')
    const c = client(body.client_id)
    if (!c) return reject(res, 'invalid_client')
    if (body.resource !== undefined && body.resource !== resource) return reject(res, 'invalid_target')
    if (body.scope !== undefined && body.scope !== scope) return reject(res, 'invalid_scope')
    const parsed = exchange.safeParse(body)
    if (!parsed.success) return reject(res)
    const a = parsed.data,
      t = now(),
      access = opaque(),
      refresh = opaque()
    const fields = [hash(access), t + 30 * minute, hash(refresh)]
    let expiresIn = 1800
    if (a.grant_type === 'authorization_code') {
      if (a.redirect_uri !== c.callback) return reject(res, 'invalid_grant')
      const result = run(
        `UPDATE oauth_grants SET access=?,accessUntil=?,refresh=?,expires=?,state=NULL,challenge=NULL,code=NULL
        WHERE client=? AND code=? AND challenge=? AND expires>?`,
        ...fields,
        t + 30 * day,
        c.id,
        hash(a.code),
        hash(a.code_verifier),
        t,
      )
      if (!result.changes) return reject(res, 'invalid_grant')
    } else {
      const old = hash(a.refresh_token)
      const result = one(
        'UPDATE oauth_grants SET access=?,accessUntil=min(?,expires),refresh=? WHERE client=? AND refresh=? AND expires>? RETURNING accessUntil',
        ...fields,
        c.id,
        old,
        t,
      )
      if (!result) {
        // Replaying a rotated refresh token revokes the whole affected connection.
        run(
          'DELETE FROM oauth_grants WHERE client=? AND id=(SELECT connection FROM oauth_spent WHERE digest=?)',
          c.id,
          old,
        )
        return reject(res, 'invalid_grant')
      }
      expiresIn = Math.floor((result.accessUntil - t) / 1000)
    }
    res.json({
      access_token: access,
      token_type: 'Bearer',
      expires_in: expiresIn,
      refresh_token: refresh,
      scope,
    })
  })

  app.post('/revoke', form, (req, res) => {
    if (!identifier.safeParse(req.body?.client_id).success || !client(req.body.client_id))
      return reject(res, 'invalid_client')
    if (typeof req.body.token !== 'string') return reject(res)
    const digest = hash(req.body.token)
    run(
      'DELETE FROM oauth_grants WHERE client=? AND (refresh=? OR access=?)',
      req.body.client_id,
      digest,
      digest,
    )
    res.json({})
  })

  return {
    verify(token) {
      if (!identifier.safeParse(token).success) return null
      const t = now()
      return (
        one(
          `SELECT owner FROM oauth_grants g JOIN oauth_clients c ON g.client=c.id
      WHERE access=? AND accessUntil>? AND expires>? AND c.issuer=?`,
          hash(token),
          t,
          t,
          origin,
        )?.owner ?? null
      )
    },
  }
}
