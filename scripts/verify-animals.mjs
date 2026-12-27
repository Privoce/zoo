import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { loadCatalog } from '../src/catalog.js'
import { checkIdentity, isGalleryHandle, loadCreators, validateCreator } from '../src/creators.js'
import { isGuestHandle, verifyGuestCard } from '../src/guest.js'
import { isPostId, postID, verifyGuestPost } from '../src/posts.js'

// The working tree stays on the trusted base. Read only the proposed JSON blob
// from Git, without checking out the merge commit or executing any PR files.
export function verifyProfilePR({ base, merge, login, headRef, headRepo }, cwd = process.cwd(), creatorsDir) {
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
  const guest = login === 'github-actions[bot]' && headRef?.startsWith('zoo/submit-')
  // Reserve the whole posts subtree, including non-JSON files and symlinks.
  if (!guest && !files.some((file) => /^animals\/(?:posts(?:\/.*)?|.*\.json)$/is.test(file))) return false
  const handle = guest ? headRef.slice('zoo/submit-'.length) : login
  const link = guest && isPostId(handle)
  if (guest) {
    if (headRepo !== 'Privoce/zoo' || (!link && !isGuestHandle(handle))) throw new Error('访客投稿来源无效。')
  } else if (
    typeof login !== 'string' ||
    login.length > 39 ||
    !/^[a-z\d]+(?:-[a-z\d]+)*$/i.test(login) ||
    isGuestHandle(login) ||
    isGalleryHandle(login)
  )
    throw new Error('需要有效的 GitHub 用户名。')
  const file = (link ? 'animals/posts/' : 'animals/') + handle + '.json'
  if (files.length !== 1 || files[0] !== file) throw new Error('名片 PR 只能更改对应的一个 JSON 文件。')
  if (guest) {
    const names = git('ls-tree', '-r', '--name-only', '-z', base, '--', 'animals').toString().split('\0')
    if (names.some((name) => name.toLowerCase() === file.toLowerCase())) throw new Error('访客只能新增文件。')
  }
  const entry = git('ls-tree', '-z', merge, '--', file).toString()
  if (!entry && !guest) return true // The GitHub author deleted their own profile.
  const oid = /^100644 blob ([a-f0-9]{40})\t/.exec(entry)?.[1]
  if (!oid) throw new Error('请提交普通 JSON 文件。')
  let data
  try {
    const bytes = git('cat-file', 'blob', oid)
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw new Error('请提交 UTF-8 编码的有效 JSON。')
  }
  const existing = loadCreators(creatorsDir)
  if (link) {
    const card = verifyGuestPost(data, existing)
    if (postID(card) !== handle) throw new Error('访客分享与分支标识不符。')
    return true
  }
  if (guest) {
    const card = verifyGuestCard(data, existing)
    if (card.author.handle !== handle) throw new Error('访客名片与分支标识不符。')
    return true
  }
  const card = validateCreator(data, login)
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
      const checked = verifyProfilePR({
        base: pr.base.sha,
        merge: process.env.GITHUB_SHA,
        login: pr.user.login,
        headRef: pr.head.ref,
        headRepo: pr.head.repo?.full_name,
      })
      console.log(checked ? 'Zoo · 名片和作者已验证' : 'Zoo · 本次没有名片更改')
    } else {
      const creators = loadCreators()
      for (const card of creators) {
        if (isGuestHandle(card.author.handle)) verifyGuestCard(card)
        else checkIdentity(card, creators)
      }
      // Also check reviewed link files against their immutable guest cards.
      loadCatalog()
      console.log('Zoo · 已验证 ' + creators.length + ' 份动物名片')
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
