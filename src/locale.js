import { z } from 'zod'

// One server instance per HTTP request. Never change the process or a user's stored UI language.
export const languageInput = z
  .enum(['en', 'zh'])
  .optional()
  .describe('Use the language of the current request. 根据当前对话选择 en 或 zh。')

function supported(value) {
  if (typeof value !== 'string') return
  return /^(en|zh)(?:[-_]|$)/i.exec(value.trim())?.[1].toLowerCase()
}

export function languageOf(language, meta, fallback = 'en') {
  return (
    supported(language) ?? supported(meta?.['openai/locale']) ?? supported(meta?.['webplus/i18n']) ?? fallback
  )
}

export function requestLanguage(req) {
  const header = req.acceptsLanguages().map(supported).find(Boolean)
  return languageOf(req.body?.params?.arguments?.language, req.body?.params?._meta, header)
}

export const translator = (language) => (en, zh) => (language === 'zh' ? zh : en)
