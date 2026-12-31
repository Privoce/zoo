import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { BlockList, isIP } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { species } from '../public/animals.js'
import { publicEmail, isCreatorName, publicLink } from '../public/author.js'
import { compileCharacter } from '../public/character.js'
import { galleryHandle } from '../public/starter.js'
import { imageLimit, isPostImage } from '../public/preview.js'

const directory = fileURLToPath(new URL('../animals/', import.meta.url))
export const galleryDirectory = fileURLToPath(new URL('../examples/characters/', import.meta.url))

// The complete library follows the files in main. galleryIds only selects
// which examples are shown together in the optional gallery preview.
export function gallerySources(dir = galleryDirectory) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.name.endsWith('.js'))
    .map((entry) => {
      const id = entry.name.slice(0, -3)
      if (
        !entry.isFile() ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) ||
        id.length > 35 ||
        /^[a-f0-9]{16}$/.test(id)
      )
        throw Error('Invalid gallery filename: ' + entry.name)
      return id
    })
    .sort()
}

// A retired ID can still exist in old local adoption files. Never transfer
// those subscriptions to a new contributor.
function reservedHandles(ids) {
  return new Set(['zoo-sumi', ...ids.map(galleryHandle)])
}

export function isGalleryHandle(value) {
  return value.toLowerCase().startsWith('zoo-') && reservedHandles(gallerySources()).has(value.toLowerCase())
}
const handle = z
  .string()
  .min(1)
  .max(39)
  .regex(/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/)
const singleLine = z
  .string()
  .regex(/^[^\p{Cc}\p{Bidi_Control}\u2028\u2029]*$/u)
  .trim()
const title = singleLine.min(1).max(36)
const url = z
  .string()
  .max(2048)
  .refine((value) => publicLink(value)?.protocol === 'https:')
// Keep validation offline. A reviewer still checks that the destination is public.
const privateHosts = new BlockList()
for (const [ip, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['224.0.0.0', 3],
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
])
  privateHosts.addSubnet(ip, prefix, isIP(ip) === 6 ? 'ipv6' : 'ipv4')
const postURL = z
  .string()
  .max(2048)
  .refine((value) => {
    const parsed = publicLink(value)
    if (!parsed) return false
    const host = parsed.hostname.replace(/^\[|\]$|\.$/g, '')
    const version = isIP(host)
    if (version) return !privateHosts.check(host, version === 6 ? 'ipv6' : 'ipv4')
    return host.includes('.') && !/\.(localhost|local|internal|lan|home|localdomain)$/.test(host)
  })
const postTitle = singleLine.min(1).max(68)
const postSummary = singleLine.min(1).max(320)
// Reviewed thumbnails live alongside the catalog. Never follow a path
// from a submitted post outside this directory or download an image.
export function postThumbnail(name) {
  if (typeof name !== 'string' || !/^[a-z0-9-]{1,80}\.(jpg|png|webp)$/.test(name)) return
  const file = join(directory, 'media', name)
  const stat = lstatSync(file, { throwIfNoEntry: false })
  if (!stat?.isFile() || stat.size > imageLimit) return
  const type = name.endsWith('.jpg') ? 'jpeg' : name.split('.')[1]
  const image = 'data:image/' + type + ';base64,' + readFileSync(file).toString('base64')
  if (isPostImage(image)) return image
}
const post = z.strictObject({
  id: z.int().positive(),
  publishedAt: z.iso.datetime({ offset: true }).refine((value) => Number.isFinite(Date.parse(value))),
  title: postTitle,
  summary: postSummary.optional(),
  titleZh: postTitle.optional(),
  summaryZh: postSummary.optional(),
  image: z
    .string()
    .refine((value) => !!postThumbnail(value))
    .optional(),
  imageAlt: singleLine.min(1).max(180).optional(),
  imageAltZh: singleLine.min(1).max(180).optional(),
  category: z.enum(['web', 'news', 'image', 'video']),
  url: postURL,
})
export const creatorSchema = z.strictObject({
  author: z.strictObject({
    handle,
    name: title,
    bio: singleLine.max(140),
    email: z.string().max(254).regex(publicEmail).optional(),
    links: z.array(z.strictObject({ title, url })).max(5),
  }),
  animal: z.strictObject({
    name: z
      .string()
      .trim()
      .min(1)
      .max(12)
      .regex(/^[\p{L}\p{M}\p{N} _·-]+$/u),
    species: z.enum(Object.keys(species)),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    sketch: z.string().optional(),
  }),
  ability: z
    .strictObject({
      trigger: z.enum(['manual', 'idle', 'arrival', 'post']),
      prompt: singleLine.min(1).max(320),
      line: singleLine.min(1).max(80),
      personality: singleLine.min(1).max(120).optional(),
      capability: singleLine.min(1).max(120).optional(),
      permissions: z
        .array(z.enum(['web_search', 'private_data', 'external_action', 'schedule']))
        .max(4)
        .refine((list) => new Set(list).size === list.length)
        .optional(),
    })
    .optional(),
  posts: z
    .array(post)
    .max(60)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length)
    .optional(),
})

export function validateCreator(value, filenameHandle) {
  const parsed = creatorSchema.safeParse(value)
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join('.') || 'root')
    throw new Error('请检查字段 ' + [...new Set(fields)].join(', '))
  }
  if (parsed.data.author.handle !== filenameHandle) throw new Error('文件名与 author.handle 不一致')
  if (filenameHandle !== 'suhan1996' && isCreatorName(parsed.data.animal.name)) {
    throw new Error('动物名称与 Zoo 作者或其动物重名。')
  }
  const { sketch } = parsed.data.animal
  if (sketch !== undefined) {
    if (filenameHandle.toLowerCase() === 'suhan1996') throw new Error('请检查字段 animal.sketch')
    try {
      // Reuse the renderer's byte, XML and drawing limits. Never run the drawing.
      compileCharacter(sketch)
    } catch {
      throw new Error('请检查字段 animal.sketch，使用 Zoo 支持的 drawAnimal(p, z) 函数。')
    }
  }
  return parsed.data
}

// Apply the same attribution checks to direct contributions and guest submissions.
export function checkIdentity(card, existing) {
  const founder = 'suhan1996'
  if (card.author.handle === founder) return
  const owner = existing.find((record) => record.author.handle === founder)
  const reserved = (name) => isCreatorName(name.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, ''))
  if (
    reserved(card.author.name) ||
    reserved(card.animal.name) ||
    reserved(card.author.handle) ||
    (owner?.author.email && card.author.email?.toLowerCase() === owner.author.email.toLowerCase())
  )
    throw new Error('请使用自己的署名、动物名和联系邮箱。')
}

// Read reviewed JSON as data only. Never load a contributor module or fetch links.
export function loadCreators(dir = directory, sketches = gallerySources()) {
  const reserved = reservedHandles(sketches)
  const entries = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.name.endsWith('.json'))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
  const known = new Set()
  return entries.map((entry) => {
    const id = entry.name.slice(0, -5)
    if (!entry.isFile() || !handle.safeParse(id).success)
      throw new Error('animals 目录下的 JSON 必须是以作者标识命名的普通文件')
    if (reserved.has(id.toLowerCase())) throw new Error('动物库保留标识 ' + id)
    if (known.has(id.toLowerCase())) throw new Error('用户名重复 ' + id)
    known.add(id.toLowerCase())
    let data
    try {
      const bytes = readFileSync(join(dir, entry.name))
      data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    } catch {
      throw new Error(entry.name + ' 需要 UTF-8 编码的有效 JSON')
    }
    try {
      return validateCreator(data, id)
    } catch (error) {
      throw new Error(entry.name + ' · ' + error.message)
    }
  })
}
