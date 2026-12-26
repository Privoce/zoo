// Only the address belongs in a mailto URI. Do not allow mail headers or a body.
export const publicEmail = /^(?!\.)(?!.*\.\.)[a-z0-9_+.%\-]*[a-z0-9_+%\-]@(?:[a-z0-9][a-z0-9\-]*\.)+[a-z]{2,}$/i
export const mailHref = (email) => 'mailto:' + encodeURIComponent(email).replace('%40', '@')
export const profileURL = (author) => location.origin + '/@' + author.handle

export function isCreatorName(name) {
  const normalized = name
    .normalize('NFKC')
    .replace(/[ _·-]/gu, '')
    .toLowerCase()
  return ['capybara', 'capi', 'hansu', 'suhan1996', 'creatorsuhan1996'].includes(normalized)
}
