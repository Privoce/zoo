import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { loadCreators, validateCreator } from '../src/creators.js'
import { isCreatorName } from '../public/author.js'

const founder = 'suhan1996'
function checkIdentity(card, existing) {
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

// The working tree stays on the trusted base. Read only the proposed JSON blob
// from Git, without checking out the merge commit or executing any PR files.
export function verifyProfilePR({ base, merge, login }, cwd = process.cwd()) {
  if (![base, merge].every((value) => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)))
    throw new Error('缺少有效的 GitHub 提交编号。')
  const git = (...args) =>
    execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024 })
  // A rename must count as both deletion and addition, including cross-directory moves.
  const files = git(
    'diff',
    '--no-renames',
    '--no-ext-diff',
    '--no-textconv',
    '--name-only',
    '-z',
    base,
    merge,
    '--',
  )
    .toString()
    .split('\0')
    .filter(Boolean)
  if (!files.some((file) => /^animals\/.*\.json$/is.test(file))) return false
  if (typeof login !== 'string' || login.length > 39 || !/^[a-z\d]+(?:-[a-z\d]+)*$/i.test(login))
    throw new Error('需要有效的 GitHub 用户名。')
  const file = 'animals/' + login + '.json'
  if (files.length !== 1 || files[0] !== file)
    throw new Error('名片 PR 只能更改 animals/你的GitHub用户名.json 一个文件。')
  const entry = git('ls-tree', '-z', merge, '--', file).toString()
  if (!entry) return true // The PR author deleted their own profile.
  const oid = /^100644 blob ([a-f0-9]{40})\t/.exec(entry)?.[1]
  if (!oid) throw new Error('请提交普通 JSON 文件。')
  let data
  try {
    const bytes = git('cat-file', 'blob', oid)
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw new Error('请提交 UTF-8 编码的有效 JSON。')
  }
  const card = validateCreator(data, login)
  const existing = loadCreators()
  if (
    existing.some(({ author }) => author.handle !== login && author.handle.toLowerCase() === login.toLowerCase())
  )
    throw new Error('已存在同名账号，请保留原文件名。')
  checkIdentity(card, existing)
  return true
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    if (process.argv.includes('--pull-request')) {
      const { pull_request: pr } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
      const checked = verifyProfilePR({ base: pr.base.sha, merge: process.env.GITHUB_SHA, login: pr.user.login })
      console.log(checked ? 'Zoo · 名片和作者已验证' : 'Zoo · 本次没有名片更改')
    } else {
      const creators = loadCreators()
      for (const card of creators) checkIdentity(card, creators)
      console.log('Zoo · 已验证 ' + creators.length + ' 份动物名片')
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
