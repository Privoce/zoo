import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, get } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { unzipSync } from 'fflate'
import { localAnimal } from '../public/starter.js'
import { capiPack } from '../src/capi.js'
import { capiAssets } from '../src/capi-assets.js'
import { directoryRss } from '../src/library.js'

const bundle = unzipSync(capiAssets(capiPack('https://example.test'))['capi.zip'])

async function start(t, port = 0, savedDirectory, args = []) {
  const dir = mkdtempSync(join(tmpdir(), 'Zoo runner-'))
  const file = (name) => join(dir, name)
  const read = (name) => readFileSync(file(name), 'utf8')
  for (const [name, bytes] of Object.entries(bundle)) writeFileSync(file(name), bytes)
  const creators = JSON.parse(read('creators.json'))
  creators.push({ author: { handle: 'sample' } })
  writeFileSync(file('creators.json'), JSON.stringify(creators))
  if (savedDirectory) writeFileSync(file('directory.js'), savedDirectory)
  // Replace fetch before the extracted runner starts. No live network calls.
  writeFileSync(
    file('stub.mjs'),
    `
    import { appendFileSync,readFileSync } from 'node:fs'
    globalThis.fetch=async(url,{redirect,credentials}={})=>{
      appendFileSync('requests',JSON.stringify({url,redirect,credentials})+'\\n')
      if(url.endsWith('/creator_sample.xml'))return new Response('<rss><zoo:animal id="creator_sample" /></rss>')
      if(url.endsWith('/library.xml'))return new Response(readFileSync('library.xml'))
      throw Error('offline')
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
  const modules = new Set(['app.js', 'profile.js', 'mine.js', 'greeting.js', 'capi.js', 'p5.min.js'])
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

test('--offline serves the folder, saved catalog and bundled posts with no outbound requests', async (t) => {
  const online = await start(t)
  const initial = JSON.parse(Buffer.from(bundle['creators.json']))
  const added = {
    author: { handle: 'test-owl', name: 'Test', bio: '', links: [] },
    animal: { name: 'Moon', species: 'fox', color: '#ffeedd' },
  }
  const catalog = [...initial, added]
  writeFileSync(join(online.dir, 'library.xml'), directoryRss(catalog))
  assert.equal((await online.request('/feed/library.xml')).status, 200)
  assert.match(online.read('requests'), /library\.xml/)

  const { base, read, request } = await start(t, 0, online.read('directory.js'), ['--offline'])
  for (const page of ['/', '/viewer.html?offline=0', '/@test-owl']) {
    const response = await request(page)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-security-policy'), /connect-src 'self';/)
  }
  const directory = await request('/creators.json')
  assert.equal(directory.headers.get('x-zoo-offline'), '1')
  assert.deepEqual(await directory.json(), catalog)
  const feed = await request('/feed/creator_suhan1996.xml')
  assert.equal(feed.headers.get('x-zoo-feed'), 'stale')
  assert.equal(await feed.text(), read('feed.xml'))
  assert.equal(await (await request('/feed.xml')).text(), read('feed.xml'))
  for (const path of ['/feed/library.xml', '/feed/creator_test-owl.xml', '/feed/creator_test-owl.xml?offline=0'])
    assert.equal((await request(path)).status, 503)
  const pet = { name: 'Ink', species: 'cat', color: '#345678' }
  const tag = (await request('/mine.js')).headers.get('etag')
  const updated = await request('/mine.js', {
    method: 'PUT',
    headers: { Origin: base, 'X-Zoo-Local': '1', 'Content-Type': 'application/json', 'If-Match': tag },
    body: JSON.stringify(pet),
  })
  assert.equal(updated.status, 204)
  assert.equal(read('mine.js'), localAnimal(pet))
  assert.throws(() => read('requests'), { code: 'ENOENT' })
})

test('a local preview restricts connections without changing the normal launcher', async (t) => {
  const { request, read } = await start(t)
  const preview = await request('/?mine&offline=1')
  assert.match(preview.headers.get('content-security-policy'), /connect-src 'self';/)
  assert.equal(await (await request('/feed/creator_suhan1996.xml?offline=1')).text(), read('feed.xml'))
  assert.throws(() => read('requests'), { code: 'ENOENT' })
  assert.match((await request('/')).headers.get('content-security-policy'), /connect-src 'self' https:;/)
  assert.equal((await request('/creators.json')).headers.has('x-zoo-offline'), false)
  assert.equal((await request('/feed/creator_sample.xml')).status, 200)
  assert.match(read('requests'), /creator_sample\.xml/)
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

test('approved RSS profiles survive a restart without executing XML text or restoring removed entries', async (t) => {
  const kit = await start(t)
  const file = join(kit.dir, 'library.xml')
  const path = '/feed/library.xml'
  const api = async (next) => {
    const response = await next.request('/creators.json')
    assert.equal(response.headers.get('x-zoo-directory'), 'current')
    return response.json()
  }
  const preview = (next) => {
    const context = { window: {} }
    runInNewContext(next.read('directory.js'), context)
    assert.equal(context.window.evil, undefined)
    return JSON.parse(JSON.stringify(context.window.zooDirectory))
  }
  const initial = preview(kit)
  assert.deepEqual(initial, JSON.parse(Buffer.from(bundle['creators.json'])))
  const founder = initial.find((c) => c.author.handle === 'suhan1996')
  const artist = {
    author: { handle: 'ink', name: 'Artist', bio: '</script>"; window.evil = true; // & <p>', links: [] },
    animal: {
      name: 'Kite',
      species: 'fox',
      color: '#ffffff',
      sketch: 'function drawAnimal(p, z) {\r\n if (z.t < 10 && z.gazeX > 0) p.circle(0, 0, 75)\r\n}',
    },
  }
  // Failed attempts must not delay discovery after the connection returns.
  for (const invalid of [
    [artist],
    [founder, founder],
    [founder, { ...artist, animal: { ...artist.animal, sketch: 'window.evil = true' } }],
  ]) {
    writeFileSync(file, directoryRss(invalid))
    assert.equal((await kit.request(path)).status, 503)
    assert.deepEqual(preview(kit), initial)
  }
  const current = [founder, artist]
  writeFileSync(file, directoryRss(current))
  assert.equal((await kit.request(path)).status, 200)
  assert.deepEqual(await api(kit), current)
  assert.deepEqual(preview(kit), current)
  assert.doesNotMatch(kit.read('directory.js'), /<\/script>/)
  assert.equal((await kit.request('/feed/creator_sample.xml')).status, 404)
  // A clean port, browser and process can read this folder when offline.
  const offline = await start(t, 0, kit.read('directory.js'))
  assert.deepEqual(await api(offline), current)
  assert.equal((await offline.request('/feed/creator_ink.xml')).status, 503)
  assert.equal((await offline.request('/feed/creator_sample.xml')).status, 404)
  const incomplete = await start(t, 0, kit.read('directory.js').slice(0, -6))
  assert.deepEqual(await api(incomplete), JSON.parse(incomplete.read('creators.json')))
})

test('only subscribed directory feeds use the fixed host, bundled Capybara works offline and requests are cached', async (t) => {
  const { read, request } = await start(t)
  for (const path of ['/feed/creator_other.xml', '/feed/creator_sample.json', '/feed/creator_%2Fexample.xml']) {
    assert.equal((await request(path)).status, 404)
  }
  const expected = []
  for (const handle of ['suhan1996', 'sample']) {
    const path = '/feed/creator_' + handle + '.xml'
    const first = await request(path + '?url=https://example.com')
    assert.equal(first.status, 200)
    assert.equal(first.headers.get('x-zoo-feed'), handle === 'sample' ? null : 'stale')
    assert.match(first.headers.get('content-type'), /rss\+xml/)
    const xml = await first.text()
    assert.equal(xml, handle === 'sample' ? '<rss><zoo:animal id="creator_sample" /></rss>' : read('feed.xml'))
    assert.equal(await (await request(path)).text(), xml)
    expected.push({
      url: 'https://zoo-mcp-library.vercel.app' + path,
      redirect: 'error',
      credentials: 'omit',
    })
  }
  assert.deepEqual(
    read('requests')
      .trim()
      .split('\n')
      .map((row) => JSON.parse(row)),
    expected,
  )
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
