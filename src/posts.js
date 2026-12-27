import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { creatorSchema } from './creators.js'
import { isGuestHandle, verifyGuestCard } from './guest.js'

const post = creatorSchema.shape.posts.unwrap().element
export const linkFields = z.strictObject({
  url: post.shape.url,
  title: z.string().trim().min(1).max(68).optional(),
  category: post.shape.category.optional(),
})

function category({ pathname, hostname }) {
  if (/\.(png|gif|webp|avif|jpe?g)$/i.test(pathname)) return 'image'
  if (
    /\.(mp4|webm|mov)$/i.test(pathname) ||
    /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|bilibili\.com)$/i.test(hostname)
  )
    return 'video'
  if (/(^|\.)(news|nytimes|bbc|reuters|theguardian|apnews)\./i.test(hostname)) return 'news'
  return 'web'
}

export function publicPost(input, id, publishedAt = new Date().toISOString()) {
  const fields = linkFields.parse(input)
  const parsed = new URL(fields.url)
  const result = post.parse({
    id,
    publishedAt,
    title: fields.title ?? parsed.host.slice(0, 68),
    category: fields.category ?? category(parsed),
    url: fields.url,
  })
  if (/zoo_(?:web|mcp|hook|feed)_/i.test(JSON.stringify(result))) throw Error('Remove private keys.')
  return result
}

// An immutable file per link lets two reviewed submissions merge in either
// order. Retries of the same post share an ID, even across different days.
export const isPostId = (id) => typeof id === 'string' && /^link-[0-9a-f]{16}$/.test(id)
export function postID({ handle, post: { url, title, category } }) {
  const key = JSON.stringify([handle, url, title, category])
  return 'link-' + createHash('sha256').update(key).digest('hex').slice(0, 16)
}

export function makeGuestPost(handle, input, publishedAt) {
  if (!isGuestHandle(handle) || handle !== handle.toLowerCase()) throw Error('Invalid animal.')
  const card = { handle, post: publicPost(input, 1, publishedAt) }
  card.post.id = parseInt(postID(card).slice(5, 17), 16) + 1
  return card
}

export function verifyGuestPost(card, existing) {
  const {
    handle,
    post: { url, title, category, publishedAt },
  } = card
  const checked = makeGuestPost(handle, { url, title, category }, publishedAt)
  if (!isDeepStrictEqual(checked, card)) throw Error('Invalid link record.')
  if (existing) {
    const owner = existing.find((entry) => entry.author.handle === handle)
    if (!owner) throw Error('Missing guest animal.')
    verifyGuestCard(owner)
  }
  return checked
}

export function attachGuestPosts(profiles, dir) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch (error) {
    if (error.code === 'ENOENT') return
    throw error
  }
  const groups = new Map()
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) throw Error('Unexpected file in animals/posts.')
    const bytes = readFileSync(join(dir, entry.name))
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    const card = verifyGuestPost(data, profiles)
    if (entry.name !== postID(card) + '.json') throw Error('Wrong link filename.')
    if (!groups.has(card.handle)) groups.set(card.handle, new Map())
    const posts = groups.get(card.handle)
    if (posts.has(card.post.id)) throw Error('Duplicate link ID.')
    posts.set(card.post.id, card.post)
  }
  for (const profile of profiles) {
    const posts = groups.get(profile.author.handle)
    if (posts)
      profile.posts = [...posts.values()]
        .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || b.id - a.id)
        .slice(0, 60)
  }
}
