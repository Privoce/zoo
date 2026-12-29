import { standaloneData } from './client.js'
import { language, L } from './i18n.js'
import { sameAppearance, starterAnimal } from './starter.js'

function previousZoo() {
  try {
    const { pet, subscriptions } = JSON.parse(localStorage.getItem('zoo:local:v1'))
    const { name, species, color, sketch } = pet
    const data = standaloneData(JSON.stringify({ pet: { name, species, color, sketch }, subscriptions }))
    if (!data) return
    const ids = Object.keys(data.subscriptions)
    if (sameAppearance(data.pet, starterAnimal) && ids.length === 1 && ids[0] === 'creator_suhan1996') return
    return data
  } catch {
    // Storage can be disabled, empty or unreadable.
  }
}

function personalize(html, data) {
  const tag = '<script type="application/json" id="zoo-data">'
  const start = html.indexOf(tag)
  if (start < 0 || start !== html.indexOf('<script') || start !== html.lastIndexOf(tag)) throw Error()
  const from = start + tag.length
  const end = html.indexOf('</script>', from)
  if (end < 0 || !standaloneData(html.slice(from, end))) throw Error()
  // Preserve the CSP and both hashed scripts byte for byte, including when
  // a custom drawing contains HTML or string replacement characters.
  return html.slice(0, from) + JSON.stringify(data).replaceAll('<', '\\u003c') + html.slice(end)
}

export function exportSave(container) {
  if (!container || !previousZoo()) return
  const button = document.createElement('button')
  const note = document.createElement('p')
  button.type = 'button'
  button.textContent = L('Save my previous Zoo as HTML', '将原来的 Zoo 保存为 HTML')
  note.id = 'old-save-note'
  note.setAttribute('role', 'status')
  button.setAttribute('aria-describedby', note.id)
  const limits = L('Includes only your character and adoptions.', '仅包含你的动物和领养记录。')
  note.textContent = limits
  button.addEventListener('click', async () => {
    if (button.disabled) return
    button.disabled = true
    try {
      const data = previousZoo()
      if (!data) throw Error()
      const response = await fetch('/Zoo.html', {
        method: 'GET',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(30000),
      })
      if (!response.ok) throw Error()
      const html = personalize(await response.text(), data)
      const link = document.createElement('a')
      link.download = 'Zoo.html'
      link.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      link.click()
      note.textContent = limits
    } catch {
      note.textContent = L('Couldn’t create Zoo.html. Try again.', '无法生成 Zoo.html，请重试。')
    } finally {
      button.disabled = false
    }
  })
  container.append(button, note)
}

const container = globalThis.document?.getElementById('old-save')
if (container) {
  document.documentElement.lang = language()
  document.title = document.querySelector('h1').textContent = L('Export a previous Zoo', '导出原来的 Zoo')
  exportSave(container)
  if (!container.childElementCount)
    container.textContent = L(
      'No custom Zoo found. Use the browser and profile where you saved it.',
      '未找到自定义的 Zoo。请使用之前保存 Zoo 时的浏览器和个人资料。',
    )
}
