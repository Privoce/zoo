import { BlobPreconditionFailedError } from '@vercel/blob'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { IncomingMessage, ServerResponse } from 'node:http'
import { isIP, Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { capiApp, createZoo } from './server.js'

const key = 'zoo/state.sqlite'
const maxBody = 24 * 1024
const maxSnapshot = 16 * 1024 * 1024

function originFor(host, configured) {
  if (configured) {
    const url = new URL(configured)
    return url.protocol === 'https:' && host === url.host ? url.origin : null
  }
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/i.test(host) ? 'https://' + host : null
}

function clientIp(req, env) {
  if (env.VERCEL === '1') {
    const ip = req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for']
    if (isIP(ip)) return ip
  }
  return req.socket?.remoteAddress || 'unknown'
}

async function buffer(stream, limit) {
  const chunks = []
  let length = 0
  for await (const chunk of stream) {
    const bytes = Buffer.from(chunk)
    length += bytes.length
    if (length > limit) throw new RangeError()
    chunks.push(bytes)
  }
  return Buffer.concat(chunks)
}

// Vercel may have consumed the original request stream before invoking the function.
async function requestBody(req) {
  if (req.method !== 'POST') return Buffer.alloc(0)
  if (Number(req.headers['content-length']) > maxBody) throw new RangeError()
  const body = req.body
  if (body === undefined) return buffer(req, maxBody)
  if (Buffer.isBuffer(body)) return body
  if (typeof body === 'string') return Buffer.from(body)
  if (req.headers['content-type']?.startsWith('application/x-www-form-urlencoded'))
    return Buffer.from(new URLSearchParams(body).toString())
  return Buffer.from(JSON.stringify(body))
}

// Run Express in-process. Buffer even SDK writeHead/write/end so a credential,
// redirect or successful tool result cannot escape before the conditional PUT.
async function dispatch(app, req, bytes, ip) {
  const socket = new Socket()
  socket.encrypted = true
  Object.defineProperty(socket, 'remoteAddress', { value: ip })
  const input = new IncomingMessage(socket)
  input.method = req.method
  input.url = req.url
  input.httpVersion = '1.1'
  const headers = { ...req.headers, 'content-length': String(bytes.length) }
  delete headers['transfer-encoding']
  input.headers = headers
  input.rawHeaders = Object.entries(headers).flatMap(([k, v]) => [k, String(v)])
  if (bytes.length) input.push(bytes)
  input.push(null)
  input.complete = true
  const output = new ServerResponse(input)
  const chunks = []
  try {
    return await new Promise((resolve, reject) => {
      output.writeHead = (status, message, fields) => {
        output.statusCode = status
        for (const [name, value] of Object.entries(fields ?? (typeof message === 'object' ? message : {})))
          output.setHeader(name, value)
        return output
      }
      output.flushHeaders = () => {}
      output.write = (chunk, encoding) => {
        chunks.push(Buffer.from(chunk, typeof encoding === 'string' ? encoding : undefined))
        return true
      }
      output.end = (chunk, encoding) => {
        if (chunk != null && typeof chunk !== 'function') output.write(chunk, encoding)
        output.finished = true
        resolve({ status: output.statusCode, headers: output.getHeaders(), body: Buffer.concat(chunks) })
        output.emit('finish')
        output.emit('close')
        return output
      }
      output.once('error', reject)
      app(input, output, reject)
    })
  } finally {
    socket.destroy()
  }
}

async function load(store, options) {
  const result = await store.get(key, { ...options, useCache: false })
  if (result === null) return {}
  const { statusCode, stream, blob } = result
  if (statusCode !== 200 || !blob.etag || blob.size > maxSnapshot) throw new Error()
  const bytes = await buffer(stream, maxSnapshot)
  // SDK reports size 0 when an origin response lacks Content-Length.
  if ((blob.size && bytes.length !== blob.size) || bytes.toString('ascii', 0, 16) !== 'SQLite format 3\0')
    throw new Error()
  return { bytes, etag: blob.etag }
}

async function writeTag(store, token, snapshot) {
  const { etag, bytes } = snapshot
  if (!etag?.startsWith('W/')) return etag
  // Private GET can return a weak HTTP validator (W/"..."), even with
  // useCache:false. Blob PUT expects the strong, quoted tag from its API.
  // Only use head() if it still describes the bytes we actually processed.
  // A concurrent change here must restart the request on the new snapshot.
  const metadata = await store.head(key, { token })
  if (!metadata.etag || metadata.etag.startsWith('W/')) throw new Error()
  if (metadata.etag !== etag.slice(2) || metadata.size !== bytes.length) throw new BlobPreconditionFailedError()
  return metadata.etag
}

function canWrite(method, route, response, body, existing) {
  if (method === 'GET') return route === '/authorize' && response.status === 302
  // A reused refresh token revokes the grant even though OAuth returns invalid_grant.
  if (method === 'POST' && route === '/token' && response.status === 400) return existing
  if (method !== 'POST' || response.status < 200 || response.status >= 400) return false
  if (!/^\/mcp(\/|$)/.test(route)) return true
  if (!response.body.length || JSON.parse(body).method !== 'tools/call') return false
  const reply = JSON.parse(response.body)
  return Boolean(reply.result && !reply.result.isError)
}

async function run(snapshot, req, body, route, ip, base) {
  const dir = mkdtempSync(join(tmpdir(), 'zoo-'))
  const path = join(dir, 'state.sqlite')
  try {
    if (snapshot.bytes) writeFileSync(path, snapshot.bytes, { mode: 0o600 })
    const zoo = createZoo({ path, base, hosted: true })
    let response
    try {
      response = await dispatch(zoo.app, req, body, ip)
    } finally {
      zoo.close() // Last SQLite connection checkpoints the WAL.
    }
    if (!canWrite(req.method, route, response, body, Boolean(snapshot.bytes))) return { response }
    const bytes = readFileSync(path)
    if (bytes.length > maxSnapshot) throw new Error()
    return { response, updated: snapshot.bytes?.equals(bytes) ? null : bytes }
  } finally {
    rmSync(dir, { force: true, recursive: true })
  }
}

function send(res, { status, headers, body }) {
  res.statusCode = status
  for (const [name, value] of Object.entries(headers)) {
    if (!['connection', 'transfer-encoding', 'content-length'].includes(name)) res.setHeader(name, value)
  }
  res.end(body)
}

export function createSnapshotHandler(store, env = process.env) {
  // Per warm instance, in addition to the app's own validation.
  const registrations = new Map()
  let reset = 0,
    mutations = 0
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    function json(status, value) {
      res.statusCode = status
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify(value))
    }
    function busy() {
      res.setHeader('Retry-After', '60')
      return json(429, { error: '请求过于频繁，请稍后重试。' })
    }
    try {
      const base = originFor(req.headers.host, env.ZOO_ORIGIN)
      if (!base || (req.headers.origin !== undefined && req.headers.origin !== base))
        return json(403, { error: '来源不受支持。' })
      const route = req.url.split('?')[0].replace(/\/$/, '').toLowerCase()
      if (req.method === 'GET' && route === '/health') return json(200, { ok: true, service: 'zoo' })
      const options = { access: 'private', token: env.BLOB_READ_WRITE_TOKEN }
      const ip = clientIp(req, env)
      if (Date.now() >= reset) {
        registrations.clear()
        mutations = 0
        reset = Date.now() + 60000
      }
      if (req.method === 'POST' && ['/api/session', '/register'].includes(route)) {
        const n = registrations.get(ip) || 0
        if (n >= 30) return busy()
        registrations.set(ip, n + 1)
      }
      let body
      try {
        body = await requestBody(req)
        if (body.length > maxBody) throw new RangeError()
      } catch (error) {
        return json(error instanceof RangeError ? 413 : 400, { error: '请求体过大或无效。' })
      }
      if (route === '/mcp/capi') {
        return send(res, await dispatch(capiApp(base), req, body, ip))
      }
      if (!options.token) throw new Error()
      for (let attempt = 0; attempt < 3; attempt++) {
        const snapshot = await load(store, options)
        const { response, updated } = await run(snapshot, req, body, route, ip, base)
        if (!updated) return send(res, response)
        if (attempt === 0 && ++mutations > 300) return busy()
        try {
          const ifMatch = await writeTag(store, options.token, snapshot)
          await store.put(key, updated, {
            ...options,
            contentType: 'application/octet-stream',
            addRandomSuffix: false,
            ...(ifMatch ? { allowOverwrite: true, ifMatch } : { allowOverwrite: false }),
          })
        } catch (error) {
          // Only replay known non-writes. A network error might have committed.
          if (
            error instanceof BlobPreconditionFailedError ||
            (!snapshot.etag && /already[ _-]exists/i.test(error.message))
          )
            continue
          throw error
        }
        return send(res, response)
      }
      res.setHeader('Retry-After', '1')
      return json(409, { error: '另一位访客刚刚更新了动物园，请重试。' })
    } catch {
      return json(503, { error: '动物园暂时不可用。' })
    }
  }
}
