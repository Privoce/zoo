import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { checkIdentity, creatorSchema, validateCreator } from './creators.js'

// Explicitly allow just the public drawing and attribution. In particular the
// caller cannot choose a GitHub identity, send posts or supply an AI prompt.
const { author, animal } = creatorSchema.shape
const link = author.shape.links.element.shape
// Keep Unicode checks server-side so clients with basic JSON Schema support
// can still read this tool's inputs.
const displayText = (schema) =>
  z
    .string()
    .refine((s) => !/[\p{Cc}\p{Cs}\p{Bidi_Control}\u2028\u2029\uFFFE\uFFFF]/u.test(s))
    .trim()
    .normalize()
    .min(schema.minLength || 0)
    .max(schema.maxLength)
    .refine((s) => schema.safeParse(s).success)
export const guestSchema = z.strictObject({
  author: z.strictObject({
    name: displayText(author.shape.name),
    bio: displayText(author.shape.bio).optional(),
    links: z
      .array(z.strictObject({ title: displayText(link.title), url: link.url }))
      .max(5)
      .optional(),
  }),
  animal: z.strictObject({
    name: displayText(animal.shape.name),
    species: animal.shape.species,
    color: animal.shape.color.toLowerCase(),
    sketch: z
      .string()
      .max(8192)
      .refine((s) => !/\p{Bidi_Control}/u.test(s))
      .optional(),
  }),
})

export function isGuestHandle(value) {
  return typeof value === 'string' && /^zoo-[a-f\d]{16}$/i.test(value)
}

// Fixed key order and defaults make retries produce the same branch and file.
// This public ID identifies content. It grants no rights to edit the profile.
export function guestCard(input, existing = []) {
  const parsed = guestSchema.safeParse(input)
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join('.') || 'root')
    throw new Error('请检查字段 ' + [...new Set(fields)].join(', '))
  }
  const { name, bio = '', links = [] } = parsed.data.author
  const author = { name, bio, links }
  const animal = parsed.data.animal
  const payload = JSON.stringify({ author, animal })
  if (/zoo_(?:web|mcp|hook|feed)_/i.test(payload)) throw Error('Remove private keys from the drawing and credit.')
  const handle = 'zoo-' + createHash('sha256').update(payload).digest('hex').slice(0, 16)
  const card = validateCreator({ author: { handle, ...author }, animal }, handle)
  checkIdentity(card, existing)
  if (existing.some((item) => item.author.handle.toLowerCase() === handle))
    throw new Error('这个访客标识已存在，不能覆盖已发布的名片。')
  return card
}

export function verifyGuestCard(card, existing = []) {
  if (!isGuestHandle(card?.author?.handle)) throw new Error('访客标识无效。')
  const { handle, ...author } = card.author
  const canonical = guestCard({ author, animal: card.animal }, existing)
  if (!isDeepStrictEqual(card, canonical)) throw new Error('访客名片内容与提交记录不符。')
  return canonical
}
