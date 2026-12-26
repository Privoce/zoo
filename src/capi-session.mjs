// Optional Codex SessionStart hook. This file only runs on the user's machine.
// Never read transcripts, send network requests or execute downloaded instructions.
import { readFileSync, writeFileSync, mkdirSync, rmdirSync, renameSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const file = (name) => new URL(name, import.meta.url)
const usage = process.argv[2]
const state = file('last-session.json')
const lock = file('.session-lock')
function record(now, first) {
  try {
    mkdirSync(lock, { mode: 0o700 })
  } catch {
    return false
  }
  try {
    let last
    try {
      last = JSON.parse(readFileSync(state, 'utf8')).startedAt
    } catch (error) {
      if (error.code !== 'ENOENT') return false
    }
    if (first && last !== undefined) return false
    const temp = file('.session-lock/next.json')
    writeFileSync(temp, JSON.stringify({ startedAt: now }), { mode: 0o600, flag: 'wx' })
    renameSync(temp, state)
    return Number.isSafeInteger(last) && last > 0 && now - last >= 3600000
  } finally {
    rmdirSync(lock)
  }
}

function main() {
  if (usage === '--init') {
    // Mark the first conversation once. Reinstalling must not reset the clock.
    record(Date.now(), true)
    return
  }
  if (usage !== undefined) return
  const input = JSON.parse(readFileSync(0, 'utf8'))
  if (input.hook_event_name !== 'SessionStart' || input.source !== 'startup') return
  // Read the data assignment as JSON. Never evaluate scripts in a session hook.
  const prefix = 'window.zooSubscriptions = '
  const subscriptions = readFileSync(file('subscriptions.js'), 'utf8')
  if (!subscriptions.startsWith(prefix)) return
  const capybara = JSON.parse(subscriptions.slice(prefix.length)).creator_suhan1996
  if (!['adopt', 'follow'].includes(capybara)) return
  if (!record(Date.now(), false)) return
  const behavior = JSON.stringify(fileURLToPath(file('greeting.js')))
  const page = file('index.html#greet').href
  // Use fixed, narrow instructions. Neither RSS content nor user text is hook input.
  const additionalContext = [
    'Capybara, Han Su’s Avo, is due for its local greeting after an hour without a new conversation.',
    'If local file edits are permitted, adapt only the p5 gesture in ' + behavior + '.',
    'Use window.capiGreeting(p, seconds) for a gentle 3-second nod or bounce. Return numeric lift, tilt, joy, gazeX and gazeY. Keep the same name and appearance.',
    'Show the resulting local canvas once if supported and permitted, otherwise offer its local link ' +
      page +
      '.',
    'Do not send any data, change settings, or interrupt the user’s task. No spoken or text greeting.',
  ].join(' ')
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext } }))
}

try {
  main()
} catch {
  // Invalid events or an unwritable folder must never block a conversation.
  process.exitCode = usage === '--init' ? 1 : 0
}
