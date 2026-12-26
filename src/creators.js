import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { species } from '../public/animals.js'
import { publicEmail, isCreatorName } from '../public/author.js'

const directory = fileURLToPath(new URL('../animals/', import.meta.url))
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
  .refine((value) => {
    if (!/^https:\/\/[^/]/i.test(value) || /[\s\p{Cc}\p{Bidi_Control}\\]/u.test(value)) return false
    const parsed = URL.parse(value)
    return parsed?.protocol === 'https:' && !parsed.username && !parsed.password
  })
const creator = z.strictObject({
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
  }),
})

export function validateCreator(value, filenameHandle) {
  const parsed = creator.safeParse(value)
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join('.') || 'root')
    throw new Error('请检查字段 ' + [...new Set(fields)].join(', '))
  }
  if (parsed.data.author.handle !== filenameHandle) throw new Error('文件名与 author.handle 不一致')
  if (filenameHandle !== 'suhan1996' && isCreatorName(parsed.data.animal.name)) {
    throw new Error('动物名称与 Zoo 作者或其动物重名。')
  }
  return parsed.data
}

// Read reviewed JSON as data only. Never load a contributor module or fetch links.
export function loadCreators(dir = directory) {
  const entries = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.name.endsWith('.json'))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
  const known = new Set()
  return entries.map((entry) => {
    const id = entry.name.slice(0, -5)
    if (!entry.isFile() || !handle.safeParse(id).success)
      throw new Error('animals 目录下的 JSON 必须是以 GitHub 用户名命名的普通文件')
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
