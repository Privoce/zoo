import express from 'express'
import { z } from 'zod'
import { guestCard, guestSchema } from './guest.js'
import { site } from '../public/origins.js'

// This is the one public write. The draft, adoption list, prompts, and any
// other profile fields belong on the user's device.
const submission = guestSchema.extend({
  author: guestSchema.shape.author.pick({ name: true }),
  confirmPublic: z.literal(true),
})
const maxBytes = 24 * 1024
const invalid = { state: 'invalid' }
const unavailable = { state: 'unavailable' }

function allowedOrigin(origin, hostOrigin) {
  if (origin === hostOrigin || origin === site || origin === 'null') return true
  const local = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})$/.exec(origin)
  return local && Number(local[1]) <= 65535
}

export function characterSubmission({ creators, inbox, hosted }) {
  const router = express.Router()
  router.all('/', (req, res, next) => {
    res.set('Cache-Control', 'no-store').vary('Origin')
    const origin = req.get('Origin')
    if (origin !== undefined) {
      if (!allowedOrigin(origin, res.locals.zooOrigin)) return res.status(403).json(invalid)
      res.set('Access-Control-Allow-Origin', origin)
    }
    if (req.method === 'OPTIONS') {
      return res
        .set({
          'Access-Control-Allow-Methods': 'POST',
          'Access-Control-Allow-Headers': 'Content-Type',
        })
        .status(204)
        .end()
    }
    if (req.method !== 'POST') return res.set('Allow', 'POST, OPTIONS').status(405).json(invalid)
    if (!req.is('application/json')) return res.status(415).json(invalid)
    if (Number(req.get('Content-Length')) > maxBytes) return res.status(413).json(invalid)
    next()
  })
  router.post('/', express.json({ limit: maxBytes, inflate: false }), async (req, res) => {
    let card
    try {
      const { author, animal } = submission.parse(req.body)
      card = guestCard({ author, animal }, creators)
    } catch {
      return res.status(400).json(invalid)
    }
    if (!inbox) return res.status(503).json(unavailable)
    const forwarded = hosted && req.get('x-vercel-forwarded-for')?.split(',')[0].trim()
    const { state } = await inbox.submit(card, forwarded || req.ip)
    if (state === 'limited') return res.status(429).json({ state })
    if (state !== 'queued' && state !== 'review') return res.status(503).json(unavailable)
    // Only the public ID is useful to the client. Never serialize a receipt.
    return res.status(state === 'queued' ? 202 : 200).json({ state, handle: card.author.handle })
  })
  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if ([400, 413, 415].includes(error.status)) return res.status(error.status).json(invalid)
    return res.status(503).json(unavailable)
  })
  return router
}
