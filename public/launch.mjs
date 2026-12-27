// Start one detached viewer per extracted Zoo. Only this private IPC channel
// controls it. No PID file, HTTP shutdown route, browser or shell is involved.
import { fork } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { lstatSync, statSync, unlinkSync } from 'node:fs'
import { connect, createServer } from 'node:net'
import { userInfo } from 'node:os'

process.chdir(import.meta.dirname)
const windows = process.platform === 'win32'
const { dev, ino } = statSync('.', { bigint: true })
const id = createHash('sha256')
  .update(JSON.stringify([process.cwd(), String(dev), String(ino), userInfo().username]))
  .digest('hex')
// A relative path also works in deeply nested folders on macOS.
const endpoint = windows ? '\\\\.\\pipe\\zoo-' + id : './.zoo-viewer.sock'

function socketFile() {
  if (windows) return
  const entry = lstatSync(endpoint, { throwIfNoEntry: false, bigint: true })
  if (entry && (!entry.isSocket() || entry.uid !== BigInt(process.getuid())))
    throw Error('Zoo control path is in use. No files changed.')
  return entry
}

async function existing(stop) {
  const entry = socketFile()
  if (!windows && !entry) return
  const client = connect(endpoint)
  client.setTimeout(5000, () => client.destroy(Error('Zoo did not respond.')))
  try {
    await once(client, 'connect')
  } catch (error) {
    if (error.code === 'ENOENT') return
    if (error.code !== 'ECONNREFUSED' || !entry) throw error
    // An interrupted viewer can leave a dead Unix socket. Never unlink a
    // replacement, symlink, ordinary file or a socket owned by another user.
    const stale = socketFile()
    if (stale?.ino === entry.ino && stale.dev === entry.dev) unlinkSync(endpoint)
    return
  }
  try {
    let response = ''
    let url
    for await (const chunk of client) {
      response += chunk
      if (response.length > 128) throw Error('Unexpected Zoo control response.')
      if (!url && response.includes('\n')) {
        const [owner, port] = response.trim().split(' ')
        if (owner !== id || !/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535)
          throw Error('Unexpected Zoo control response.')
        url = 'http://127.0.0.1:' + port + '/'
        // A named pipe may close both directions on end(). Wait for the
        // viewer's reply before closing our side of the connection.
        client.write(stop ? 'stop ' + id + '\n' : 'status\n')
      }
    }
    if (!url || (stop && !response.endsWith('\nstopped'))) throw Error('Zoo did not confirm the request.')
    return url
  } finally {
    client.destroy()
  }
}

async function serve() {
  if (!windows) process.umask(0o077)
  const { server } = await import('./run.mjs')
  // The foreground runner already retries a busy port with a free one.
  if (!server.listening) await new Promise((resolve) => server.once('listening', resolve))
  const port = server.address().port
  const control = createServer((socket) => {
    socket.setTimeout(5000, () => socket.destroy())
    socket.on('error', () => socket.destroy())
    socket.write(id + ' ' + port + '\n')
    let request = ''
    socket.on('data', (chunk) => {
      request += chunk
      if (request.length > 80) return socket.destroy()
      if (!request.includes('\n')) return
      socket.removeAllListeners('data')
      if (request !== 'stop ' + id + '\n' || !control.listening) return socket.end()
      control.close()
      server.close(() => socket.end('stopped'))
    })
  })
  try {
    await once(control.listen(endpoint), 'listening')
  } catch (error) {
    server.close()
    throw error
  }
}

async function start() {
  const child = fork(import.meta.filename, ['--serve'], {
    detached: true,
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    execArgv: [],
  })
  const result = await new Promise((resolve, reject) => {
    child.once('message', resolve)
    child.once('error', reject)
    child.once('exit', () => reject(Error('Zoo could not start.')))
  })
  child.unref()
  // Another simultaneous launch may have claimed this folder first.
  if (!['ready', 'EADDRINUSE', 'EEXIST'].includes(result)) throw Error(result)
  const url = await existing(false)
  if (!url) throw Error('Zoo could not start.')
  return url
}

const args = process.argv.slice(2)
if (args.length === 1 && args[0] === '--serve' && process.send) {
  try {
    await serve()
    process.send('ready')
  } catch (error) {
    process.send(error.code || error.message)
    process.exitCode = 1
  }
  process.disconnect()
} else {
  try {
    if (args.length === 1 && args[0] === '--stop') await existing(true)
    else if (!args.length) console.log((await existing(false)) ?? (await start()))
    else throw Error('Usage: node launch.mjs [--stop]')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
