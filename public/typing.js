// Native editing and IME only. The canvas paints the field, selection and caret.
export function typing() {
  let active = null

  function end() {
    if (!active) return
    const { field } = active
    active = null
    field.blur()
    field.remove()
  }

  function begin({
    id,
    label,
    value = '',
    max = 80,
    type = 'text',
    readOnly = false,
    x = 0,
    y = 0,
    onChange,
    onEnter,
    onEscape,
    onTab,
  }) {
    end()
    const field = document.createElement('input')
    // Keep type=text for selectionStart/End even with a numeric or email keyboard.
    field.type = 'text'
    field.readOnly = readOnly
    field.inputMode = type
    field.enterKeyHint = 'done'
    field.autocomplete = 'off'
    field.autocapitalize = 'off'
    field.spellcheck = false
    field.setAttribute('autocorrect', 'off')
    field.setAttribute('aria-label', label || id)
    field.tabIndex = -1
    field.maxLength = max
    field.value = value
    field.style.cssText = `
      position:fixed; width:1px; height:1px; margin:0; padding:0; border:0;
      opacity:0; clip-path:inset(50%); pointer-events:none; caret-color:transparent;
      font-size:16px; outline:none;
      left:${Math.max(0, Math.min(x, innerWidth - 1))}px;
      top:${Math.max(0, Math.min(y, innerHeight - 1))}px;`

    const edit = { id, field, composing: false }
    active = edit
    field.addEventListener('compositionstart', () => {
      edit.composing = true
    })
    field.addEventListener('compositionend', () => {
      edit.composing = false
    })
    field.oninput = () => {
      if (active === edit) onChange?.(field.value)
    }
    field.onblur = () => {
      if (active === edit) end()
    }
    field.onkeydown = (event) => {
      event.stopPropagation()
      if (edit.composing || event.isComposing || event.keyCode === 229) return
      if (event.key === 'Tab' && onTab) {
        event.preventDefault()
        end()
        onTab(event.shiftKey)
        return
      }
      if (event.key !== 'Enter' && event.key !== 'Escape') return
      event.preventDefault()
      if (event.key === 'Enter') onEnter?.(field.value)
      else onEscape?.()
    }
    field.onkeyup = field.onkeypress = (event) => event.stopPropagation()
    document.body.append(field)
    field.focus({ preventScroll: true })
    caret(field.value.length)
  }

  function read() {
    if (!active) return null
    const { id, field, composing } = active
    return { id, value: field.value, start: field.selectionStart, end: field.selectionEnd, composing }
  }

  function caret(index) {
    if (!active) return
    const { field } = active
    const at = Math.max(0, Math.min(index, field.value.length))
    field.setSelectionRange(at, at)
  }

  return { begin, end, read, caret, selectAll: () => active?.field.select() }
}
