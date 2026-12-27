import assert from 'node:assert/strict'
import { execFile, spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, get } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { runInNewContext } from 'node:vm'
import { unzipSync } from 'fflate'
import { localAnimal } from '../public/starter.js'
import { capiPack } from '../src/capi.js'
import { browserSnapshot, capiAssets } from '../src/capi-assets.js'

const pack = capiPack('https://example.test')
const directory = JSON.parse(pack.files.find(({ name }) => name === 'creators.json').text)
const feeds = { creator_suhan1996: pack.files.find(({ name }) => name === 'feed.xml').text }
const snapshot = browserSnapshot(directory, feeds)
const bundle = unzipSync(capiAssets(pack, snapshot)['capi.zip'])

function extract() {
  const dir = mkdtempSync(join(tmpdir(), 'Zoo runner-'))
  for (const [name, bytes] of Object.entries(bundle)) writeFileSync(join(dir, name), bytes)
  return dir
}

async function start(t, port = 0, args = []) {
  const dir = extract()
  const file = (name) => join(dir, name)
  const read = (name) => readFileSync(file(name), 'utf8')
  // Fail closed if the extracted runner ever tries to dial out.
  writeFileSync(
    file('stub.mjs'),
    `
    import { appendFileSync } from 'node:fs'
    globalThis.fetch=async(url)=>{
      appendFileSync('requests',String(url)+'\\n')
      throw Error('unexpected outbound request')
    }`,
  )
  const run = spawn(process.execPath, ['--import', './stub.mjs', 'run.mjs', ...args], {
    cwd: dir,
    env: { PORT: String(port) },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  t.after(async () => {
    if (run.exitCode === null && run.signalCode === null) {
      const exit = once(run, 'exit')
      run.kill()
      await exit
    }
    rmSync(dir, { recursive: true, force: true })
  })
  const [chunk] = await once(run.stdout, 'data', { signal: AbortSignal.timeout(5000) })
  const base = new URL(chunk.toString().trim()).origin
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
  return { base, dir, read, request: (path, init) => fetch(base + path, init) }
}

function managed(t, port = 0) {
  const dir = extract()
  // Deliberately run from another working directory, as an AI app might.
  async function run(...args) {
    const { stdout, stderr } = await promisify(execFile)(process.execPath, [join(dir, 'launch.mjs'), ...args], {
      env: { ...process.env, PORT: String(port) },
      timeout: 8000,
    })
    assert.equal(stderr, '')
    if (!args.length) assert.match(stdout, /^http:\/\/127\.0\.0\.1:\d+\/\r?\n$/)
    return stdout.trim()
  }
  t.after(async () => {
    try {
      await run('--stop')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
  return { dir, run }
}

test('independent copies reuse only their own detached viewer and stop safely', async (t) => {
  const occupied = createServer().listen(0, '127.0.0.1')
  await once(occupied, 'listening')
  t.after(() => occupied.close())
  const port = occupied.address().port
  const first = managed(t, port)
  const second = managed(t, port)
  // Two initial calls can arrive together from separate agent tasks.
  const [a, same, b] = await Promise.all([first.run(), first.run(), second.run()])
  assert.equal(a, same)
  assert.notEqual(a, b)
  assert.notEqual(new URL(a).port, String(port))
  assert.notEqual(new URL(b).port, String(port))
  assert.equal(await (await fetch(a)).text(), readFileSync(join(first.dir, 'viewer.html'), 'utf8'))
  assert.equal((await fetch(a + 'launch.mjs')).status, 404)
  assert.equal((await fetch(a + '.zoo-viewer.sock')).status, 404)
  assert.equal(await first.run(), a)
  const pet = localAnimal({ name: 'Pip', species: 'fox', color: '#ffaa44' })
  writeFileSync(join(first.dir, 'mine.js'), pet)
  assert.equal(await (await fetch(a + 'mine.js')).text(), pet)
  await first.run('--stop')
  await first.run('--stop')
  await assert.rejects(fetch(a))
  assert.equal(await second.run(), b)
  assert.equal(await (await fetch(b + 'mine.js')).text(), Buffer.from(bundle['mine.js']).toString())
  const restarted = await first.run()
  assert.equal(await (await fetch(restarted + 'mine.js')).text(), pet)
})

test(
  'a dead control socket is recovered and a conflicting user file is never replaced',
  { skip: process.platform === 'win32' },
  async (t) => {
    const { dir, run } = managed(t)
    const path = join(dir, '.zoo-viewer.sock')
    writeFileSync(path, 'unrelated data')
    try {
      await assert.rejects(run(), /No files changed/)
      await assert.rejects(run('--stop'), /No files changed/)
      assert.equal(readFileSync(path, 'utf8'), 'unrelated data')
    } finally {
      rmSync(path, { force: true })
    }
    // Exit without closing the socket to simulate a crashed process.
    await promisify(execFile)(
      process.execPath,
      ['-e', "require('node:net').createServer().listen('./.zoo-viewer.sock', () => process.exit(0))"],
      { cwd: dir, timeout: 4000 },
    )
    assert.ok(lstatSync(path).isSocket())
    const url = await run()
    assert.equal(lstatSync(path).mode & 0o077, 0)
    assert.equal((await fetch(url)).status, 200)
  },
)

test('extracted Zoo runs without dependencies, serves local modules, rejects unrelated files and origins', async (t) => {
  const occupied = createServer().listen(0, '127.0.0.1')
  await once(occupied, 'listening')
  t.after(() => occupied.close())
  const { dir, base, read, request } = await start(t, occupied.address().port)
  assert.notEqual(new URL(base).port, String(occupied.address().port))
  const help = spawnSync(process.execPath, ['run.mjs', '--help'], {
    cwd: dir,
    encoding: 'utf8',
    timeout: 3000,
  })
  assert.equal(help.status, 0)
  assert.match(help.stdout, /node run\.mjs/)
  assert.match(help.stdout, /--offline/)
  assert.equal(await (await request('/')).text(), read('viewer.html'))
  assert.equal(await (await request('/@suhan1996')).text(), read('profile.html'))
  const modules = new Set([
    'app.js',
    'profile.js',
    'zoo-data.js',
    'mine.js',
    'greeting.js',
    'capi.js',
    'p5.min.js',
  ])
  for (const url of JSON.parse(read('manifest.json')).personal.examples)
    modules.add(new URL(url).pathname.split('/').pop())
  for (const name of modules) {
    const res = await request('/' + name + '?v=1')
    assert.equal(res.status, 200, name)
    assert.match(res.headers.get('content-type'), /javascript/)
    assert.match(res.headers.get('cache-control'), /no-store/)
    const text = await res.text()
    assert.equal(text, read(name))
    for (const [_, dep] of text.matchAll(/from ['"]\.\/([\w.-]+\.js)['"]/g)) modules.add(dep)
  }
  for (const path of [
    '/run.mjs',
    '/session.mjs',
    '/stub.mjs',
    '/requests',
    '/hooks.json',
    '/mcp',
    '/api/session',
    '/%2e%2e%2frun.mjs',
    '//mine.js',
  ]) {
    assert.equal((await request(path)).status, 404, path)
  }
  assert.equal((await request('/', { headers: { origin: 'https://example.com' } })).status, 403)
  const wrongHost = await new Promise((resolve, reject) => {
    get(base, { headers: { Host: 'other.test' } }, (res) => {
      res.resume()
      resolve(res.statusCode)
    }).on('error', reject)
  })
  assert.equal(wrongHost, 403)
})

test('the default launcher serves the bundled library and never proxies refreshes or submissions', async (t) => {
  const { base, read, request } = await start(t)
  for (const page of ['/', '/viewer.html?offline=0', '/?mine&offline=1', '/@suhan1996']) {
    const response = await request(page)
    assert.equal(response.status, 200)
    assert.match(
      response.headers.get('content-security-policy'),
      /connect-src 'self' https:\/\/zoo\.voce\.chat\/api\/characters https:\/\/zoo\.voce\.chat\/api\/catalog\.json https:\/\/zoo\.voce\.chat\/version\.json https:\/\/zoo\.voce\.chat\/runtime\/;/,
    )
    const html = await response.text()
    assert.match(html, /<script src="\/?zoo-data\.js"><\/script>\s*([\s\S]*?)<script type="module"/)
  }
  assert.deepEqual(await (await request('/creators.json')).json(), directory)
  assert.equal(await (await request('/feed.xml')).text(), feeds.creator_suhan1996)
  const publicData = await (await request('/zoo-data.js')).text()
  assert.equal(publicData, snapshot)
  assert.equal(read('zoo-data.js'), snapshot)
  for (const path of [
    '/feed/library.xml',
    '/feed/creator_suhan1996.xml',
    '/feed/creator_sample.xml?offline=0',
    '/api/catalog.json',
    '/api/characters',
  ]) {
    assert.equal((await request(path)).status, 404)
  }
  assert.equal((await request('/api/characters', { method: 'POST' })).status, 405)
  const pet = { name: 'Ink', species: 'cat', color: '#345678' }
  const tag = (await request('/mine.js')).headers.get('etag')
  const updated = await request('/mine.js', {
    method: 'PUT',
    headers: { Origin: base, 'X-Zoo-Local': '1', 'Content-Type': 'application/json', 'If-Match': tag },
    body: JSON.stringify(pet),
  })
  assert.equal(updated.status, 204)
  assert.equal(read('mine.js'), localAnimal(pet))
  assert.equal(await (await request('/zoo-data.js')).text(), snapshot)
  assert.throws(() => read('requests'), { code: 'ENOENT' })
})

test('--offline launch commands still work without background requests', async (t) => {
  const { request, read } = await start(t, 0, ['--offline'])
  assert.equal(await (await request('/')).text(), read('viewer.html'))
  assert.equal(await (await request('/zoo-data.js')).text(), snapshot)
  assert.equal((await request('/feed/library.xml')).status, 404)
  assert.throws(() => read('requests'), { code: 'ENOENT' })
})

test('the local edit helper rejects foreign URLs, mismatched files and executable mine.js content', async (t) => {
  const { dir, read } = await start(t)
  const edit = (args) =>
    spawnSync(process.execPath, ['--import', './stub.mjs', 'edit.mjs', ...args], {
      cwd: dir,
      encoding: 'utf8',
      input: '{"name":"Ash"}',
      timeout: 4000,
    })
  for (const address of ['https://example.org', 'http://127.0.0.1:4328@other.test', 'http://127.0.0.1:4328/x']) {
    assert.equal(edit(['preview', address]).status, 1)
  }
  assert.throws(() => read('requests'), { code: 'ENOENT' })
  const other = await start(t)
  const saved = localAnimal({ name: 'Rain', species: 'frog', color: '#2fa381' })
  writeFileSync(join(dir, 'mine.js'), saved)
  const mismatch = spawnSync(process.execPath, ['edit.mjs', 'preview', other.base], {
    cwd: dir,
    encoding: 'utf8',
    input: '{"color":"#fdddee"}',
    timeout: 4000,
  })
  assert.equal(mismatch.status, 1)
  assert.match(mismatch.stderr, /different mine\.js/)
  assert.equal(read('mine.js'), saved)
  writeFileSync(join(dir, 'mine.js'), saved + 'process.exit(0)')
  assert.equal(edit(['show']).status, 1)
})

test('inlining profiles and feed text keeps markup and drawing code inert', () => {
  const bio = '</script>"; window.evil = true; // & <p>'
  const artist = {
    author: { handle: 'ink', name: 'Artist', bio, links: [] },
    animal: {
      name: 'Kite',
      species: 'fox',
      color: '#ffffff',
      sketch: 'function drawAnimal(p, z) {\r\n if (z.t < 10 && z.gazeX > 0) p.circle(0, 0, 75)\r\n}',
    },
  }
  const reviewed = { directory: [...directory, artist], feeds: { ...feeds, creator_ink: bio } }
  const script = browserSnapshot(reviewed.directory, reviewed.feeds)
  assert.doesNotMatch(script, /<\/script>/i)
  const context = { window: {} }
  runInNewContext(script, context)
  assert.equal(context.window.evil, undefined)
  assert.deepEqual(JSON.parse(JSON.stringify(context.window.zooSnapshot)), reviewed)
})

test('the folder saves one adoption mode for every animal and preserves opt-outs', async (t) => {
  const { base, dir, request, read } = await start(t)
  const headers = { Origin: base, 'X-Zoo-Local': '1', 'Content-Type': 'application/json' }
  const save = (data, h = headers) =>
    request('/subscriptions.js', { method: 'PUT', headers: h, body: JSON.stringify(data) })
  const original = read('subscriptions.js')
  assert.equal(original, 'window.zooSubscriptions = {"creator_suhan1996":"adopt"}\n')
  assert.equal((await save({}, { ...headers, Origin: 'null' })).status, 403)
  assert.equal((await save({}, { ...headers, 'X-Zoo-Local': '' })).status, 403)
  for (const invalid of [null, [], { creator_suhan1996: 'off' }, { person: 'adopt' }, { creator_a: false }]) {
    assert.equal((await save(invalid)).status, 400)
  }
  assert.equal(read('subscriptions.js'), original)
  assert.equal((await save({})).status, 204)
  assert.equal(read('subscriptions.js'), 'window.zooSubscriptions = {}\n')
  assert.equal((await save({ creator_sample: 'adopt' })).status, 204)
  assert.equal(
    await (await request('/subscriptions.js')).text(),
    'window.zooSubscriptions = {"creator_sample":"adopt"}\n',
  )
  assert.equal((await save({ creator_suhan1996: 'adopt' })).status, 204)
  assert.equal(read('subscriptions.js'), original)
  const legacy = { creator_suhan1996: 'follow', creator_sample: 'follow' }
  const before = 'window.zooSubscriptions = ' + JSON.stringify(legacy) + '\n'
  writeFileSync(join(dir, 'subscriptions.js'), before)
  const prior = await request('/subscriptions.js')
  assert.equal(await prior.text(), before)
  assert.ok((await (await request('/subscriptions.js?edit')).text()).endsWith(before))
  assert.equal(read('subscriptions.js'), before)
  assert.equal((await save(legacy, { ...headers, 'If-Match': prior.headers.get('etag') })).status, 204)
  assert.equal(
    read('subscriptions.js'),
    'window.zooSubscriptions = {"creator_suhan1996":"adopt","creator_sample":"adopt"}\n',
  )
  assert.equal(read('zoo-data.js'), snapshot)
  assert.throws(() => read('requests'), { code: 'ENOENT' })
})

test('viewer can replace mine.js with validated data from a same-origin PUT', async (t) => {
  const { base, request, read } = await start(t)
  const pet = { name: '橘子', species: 'cat', color: '#fed123' }
  const headers = { Origin: base, 'X-Zoo-Local': '1', 'Content-Type': 'application/json' }
  const put = (data, options = {}, path = '/mine.js') =>
    request(path, { method: 'PUT', headers: options.headers || headers, body: JSON.stringify(data) })
  const original = read('mine.js')
  assert.equal((await put(pet, { headers: { ...headers, Origin: 'null' } })).status, 403)
  assert.equal(
    (await put(pet, { headers: { 'X-Zoo-Local': '1', 'Content-Type': 'application/json' } })).status,
    403,
  )
  assert.equal((await put(pet, { headers: { Origin: base, 'Content-Type': 'application/json' } })).status, 403)
  assert.equal((await put(pet, { headers: { ...headers, 'Content-Type': 'text/plain' } })).status, 415)
  assert.equal((await put(pet, {}, '/greeting.js')).status, 405)
  assert.equal((await put({ name: 'a'.repeat(1024) })).status, 413)
  for (const patch of [
    { name: 'Capybara' },
    { name: 'Capi' },
    { name: 'Han Su' },
    { name: '      ' },
    { species: 'abc' },
    { name: '";alert(1)' },
    { color: 'white' },
    { js: 'anything' },
    { color: ['#000000'] },
  ]) {
    assert.equal((await put({ ...pet, ...patch })).status, 400)
  }
  assert.equal(read('mine.js'), original)
  assert.equal((await put(pet)).status, 204)
  assert.equal(read('mine.js'), localAnimal(pet))
  assert.equal(await (await request('/mine.js')).text(), localAnimal(pet))
  const artist = { ...pet, sketch: 'function drawAnimal(p, z) { p.fill(z.color); p.ellipse(0,0,74,41) }' }
  assert.equal((await put(artist)).status, 204)
  assert.equal(read('mine.js'), localAnimal(artist))
  assert.equal((await put({ ...pet, sketch: 'function drawAnimal(p, z) { p.clear() }' })).status, 400)
  assert.equal(read('mine.js'), localAnimal(artist))
})

test('a stale tab cannot overwrite an AI edit or restore a cancelled subscription', async (t) => {
  const { base, dir, request, read } = await start(t)
  const change = async (path, value, tag) =>
    request('/' + path, {
      method: 'PUT',
      headers: { Origin: base, 'X-Zoo-Local': '1', 'Content-Type': 'application/json', 'If-Match': tag },
      body: JSON.stringify(value),
    })
  const initial = (await request('/mine.js')).headers.get('etag')
  assert.ok(initial)
  assert.ok((await (await request('/mine.js?edit')).text()).includes(JSON.stringify(initial)))
  const panda = { name: '云', species: 'panda', color: '#dd6633' }
  writeFileSync(join(dir, 'mine.js'), localAnimal(panda))
  const deer = { name: '夜雾', species: 'deer', color: '#52a4d7' }
  assert.equal((await change('mine.js', deer, initial)).status, 412)
  assert.equal(read('mine.js'), localAnimal(panda))
  const current = (await request('/mine.js')).headers.get('etag')
  const saved = await change('mine.js', deer, current)
  assert.equal(saved.status, 204)
  assert.notEqual(saved.headers.get('etag'), current)
  assert.equal((await change('mine.js', panda, saved.headers.get('etag'))).status, 204)
  const old = (await request('/subscriptions.js')).headers.get('etag')
  const result = await Promise.all([change('subscriptions.js', {}, old), change('subscriptions.js', {}, old)])
  assert.deepEqual(result.map((r) => r.status).sort(), [204, 412])
  for (const mode of ['adopt', 'follow'])
    assert.equal((await change('subscriptions.js', { creator_suhan1996: mode }, old)).status, 412)
  assert.equal(read('subscriptions.js'), 'window.zooSubscriptions = {}\n')
})
