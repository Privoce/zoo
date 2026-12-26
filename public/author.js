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

// Apply the same offline link checks in the canvas and GitHub validation.
// No DNS lookup or network request is needed to build a draft.
export function hasPrivateParameters(url) {
  const fragment = url.hash.slice(1).split('?').at(-1)
  for (const params of [url.searchParams, new URLSearchParams(fragment)]) {
    for (const key of params.keys()) {
      if (/token|secret|password|signature|api.?key|^(?:key|sig|auth|session_?id|authorization)$/i.test(key))
        return true
    }
  }
  return false
}

export function publicLink(value) {
  if (!/^https?:\/\/[^/]/i.test(value) || /[\s\p{Cc}\p{Cf}\\]/u.test(value)) return null
  const url = URL.parse(value)
  if (!url || url.href.length > 2048 || url.username || url.password || hasPrivateParameters(url)) return null
  const host = url.hostname.replace(/\.$/, '')
  if (host.startsWith('[')) {
    // Canonical IPv6 literals in the global unicast range.
    return /^\[[23][\da-f]{3}:/.test(host) ? url : null
  }
  if (
    !host.includes('.') ||
    /\.(?:local|lan|internal|localhost|home|localdomain|corp|intranet|arpa|onion|nip\.io|sslip\.io)$/i.test(host)
  )
    return null
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split('.').map(Number)
    if (
      [0, 10, 127].includes(a) ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    )
      return null
  }
  return url
}
