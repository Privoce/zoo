import { species } from './animals.js'
import { isCreatorName } from './author.js'
import { createCharacterRuntime } from './character.js'
import { parse } from './acorn.js'
import { L } from './i18n.js'

const fields = ['name', 'species', 'color', 'sketch']
const invalid = () => Error(L('Ask for a new animal preview.', '请让 AI 重新生成动物预览。'))

const site = 'https://zoo-mcp-library.vercel.app'
export function chatPrompt(endpoint = site + '/mcp', viewer = site) {
  const example = designURL(viewer, { species: 'fox', color: '91d9bd', name: 'Pip' })
  const types = Object.keys(species).join(', ')
  return L(
    `Open ${endpoint} in the built-in browser if available. Help me design my Zoo animal. Ask what I want if I haven’t described it yet. Use design_animal if connected. Otherwise show a clickable preview like ${example} with my choices. Templates include ${types}. For other animals see ${site}/zoo-prompt.md for custom drawings. Let me refine it in chat and press Save myself.`,
    `有内置浏览器就打开 ${endpoint} 。帮我设计我的 Zoo 动物。如果我还没描述，先问我想要什么样的动物。已连接 Zoo 时用 design_animal，否则根据我的描述生成可点击的预览链接，例如 ${example} 。模板有 ${types}。其他动物按 ${site}/zoo-prompt.md 自绘。我可以继续在对话中调整，最后由我点保存。`,
  )
}

// Both a ChatGPT tool result and a link are untrusted proposals. Neither can
// select an owner, change an adoption, publish, or write a local file.
export function validateDesign(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw invalid()
  const keys = Object.keys(input)
  if (!keys.length || keys.some((k) => !fields.includes(k) || typeof input[k] !== 'string')) throw invalid()
  const patch = {}
  if (keys.includes('name')) {
    const name = input.name.trim()
    if (!/^[\p{L}\p{N}\p{M} _·-]{1,12}$/u.test(name) || isCreatorName(name))
      throw Error(L('Choose a different name of 1–12 characters.', '请换一个 1 到 12 个字的名字。'))
    patch.name = name
  }
  if (keys.includes('species')) {
    if (!Object.hasOwn(species, input.species)) throw invalid()
    patch.species = input.species
  }
  if (keys.includes('color')) {
    if (!/^#?[\da-f]{6}$/i.test(input.color)) throw invalid()
    patch.color = '#' + input.color.slice(-6).toLowerCase()
  }
  if (keys.includes('sketch')) {
    try {
      // Keep the server's shared renderer cache free of private drafts.
      createCharacterRuntime(parse).compileCharacter(input.sketch)
    } catch {
      throw Error(L('Ask for a simpler p5 drawing.', '请让 AI 简化 p5 画法。'))
    }
    patch.sketch = input.sketch
  }
  return patch
}

export function designURL(origin, design) {
  // Fragments stay client-side on navigation. Never put drawings in query strings.
  const params = new URLSearchParams({ design: '1', ...design })
  if (design.color) params.set('color', design.color.replace(/^#/, ''))
  return new URL('/viewer.html#' + params, origin).href
}

export function readDesign(hash) {
  if (hash.length > 26000) throw invalid()
  const params = new URLSearchParams(hash.slice(1))
  if (params.get('design') !== '1' || new Set(params.keys()).size !== params.size) throw invalid()
  params.delete('design')
  return validateDesign(Object.fromEntries(params))
}

// Explicitly choosing a template replaces the drawing. Editing just the
// name or coat keeps even a hand-drawn character intact.
export function designPreview(pet, patch) {
  const type = patch.species ?? pet.species
  const color = patch.color ?? (type === pet.species ? pet.color : species[type][1])
  const sketch = patch.sketch ?? (patch.species ? undefined : pet.sketch)
  return { name: patch.name ?? pet.name, species: type, color, sketch }
}
