import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { parse } from 'yaml'
import lib from '../.build/library.cjs'
import { demo, setup, settings, release, repo, original, marker } from './shared.mjs'
const { repository, analyze, config, resolve, Github } = lib
const apiFor = (fetcher) => new Github({ fetcher, sleep: async () => {} })
test('Single-file distributions include MIT and optional README credit survives a sync', () => {
  const license = fs.readFileSync('LICENSE', 'utf8').trimEnd()
  assert.match(license, /^MIT License\n\nCopyright \(c\) 2026 cuk3\n/)
  for (const path of ['dist/index.cjs', '.build/index.html']) {
    assert(fs.readFileSync(path, 'utf8').includes(license))
  }
  const md = lib.block(lib.view(settings()), setup, demo.tag_name, demo.html_url).markdown
  assert(!md.includes('github.com/cuk3'))
  for (const lang of ['en', 'ru']) {
    const guide = lib.instructions(repo, demo.tag_name, 'commit', setup, lang)
    const credit = guide.split('```markdown\n')[1].split('\n')[0]
    assert(credit.includes('[cuk3](https://github.com/cuk3)'))
    assert.equal(lib.replaceBlock(marker + '\n\n' + credit, md), md + '\n' + credit)
  }
})
test('T01 canonical repo and explicit tag', async () => {
  for (const s of [
    repo,
    repo + '.git',
    repo + '/releases/',
    repo + '/releases/latest',
    ' https://github.com/' + repo + '/?foo#x ',
  ]) {
    assert.deepEqual(repository(s), { repo, tag: '' })
  }
  assert.equal(repository(repo + '/releases/tag/rel%2F123').tag, 'rel/123')
  const api = apiFor(async (url) => {
    assert(!url.includes('latest'))
    return Response.json(url.includes('/assets?') ? demo.assets : demo)
  })
  assert.equal((await api.release(repo, demo.tag_name)).tag_name, demo.tag_name)
})
test('T02 reject unrelated hosts, access info, unsupported paths and missing releases', async () => {
  for (const s of [
    'http://github.com/' + repo,
    'https://github.com.other/' + repo,
    'https://x@github.com/' + repo,
    repo + '/tree/main',
    'a/..',
    'a/b/../c',
    'a/b/releases/tag/%00',
  ])
    assert.throws(() => repository(s), { code: 'BAD_URL' })
  const api = apiFor(async () => new Response('', { status: 404 }))
  await assert.rejects(api.info(repo), { code: 'REPO_UNAVAILABLE' })
  await assert.rejects(api.release(repo), { code: 'NO_RELEASE' })
  assert.equal(
    analyze(repo, release('1.0', ['source-win-x64.zip', 'App-x64.zip.sha256'])).filter((i) => i.file).length,
    0,
  )
})
test('T03 paging must finish, rate limits, timeouts and cancellation', async () => {
  const page = Array.from({ length: 100 }, (_, id) => ({ id }))
  const api = apiFor(async (url) => Response.json(url.endsWith('=1') ? page : [{ id: 100 }]))
  assert.equal((await api.assets(repo, demo)).assets.length, 101)
  for (const code of [403, 429]) {
    const broken = apiFor(async (url) =>
      url.endsWith('=1')
        ? Response.json(page)
        : new Response('rate limit', { status: code, headers: { 'retry-after': '90' } }),
    )
    await assert.rejects(broken.assets(repo, demo), { code: 'RATE_LIMIT' })
  }
  let calls = 0
  await assert.rejects(
    apiFor(async () => {
      calls++
      throw Error('timeout')
    }).info(repo),
    { code: 'NETWORK' },
  )
  assert.equal(calls, 3)
  const task = new AbortController()
  task.abort()
  await assert.rejects(new Github({ signal: task.signal }).info(repo), { name: 'AbortError' })
})
test('T04 PowerToys scope / exact URLs and sizes', () => {
  const rows = analyze(repo, demo)
  assert.equal(rows.length, 7)
  assert.equal(rows.filter((r) => r.file).length, 4)
  assert.deepEqual(
    setup.map((x) => x.size),
    [315693640, 309280656],
  )
  assert.deepEqual(
    resolve(repo, settings().buttons, demo).map((f) => f.url),
    ['x64', 'arm64'].map(
      (a) =>
        'https://github.com/microsoft/PowerToys/releases/download/v0.103.3551/PowerToysUserSetup-0.103.3551.0-' +
        a +
        '.exe',
    ),
  )
})
test('T05 architecture, ambiguity, support files and saved repositories', () => {
  const names = [
    'App-amd64.exe',
    'App-aarch64.exe',
    'App-x86.exe',
    'App-win-x64-symbols.zip',
    'App-win-x86_64.zip',
    'App-arm64-x64.exe',
    'App-Win64.msi',
    'App-arm64-portable.exe',
    'App-linux-x64.zip',
    'App-arm32.exe',
    'App-32-bit.exe',
  ]
  const rows = analyze(repo, release('1.0', names))
  assert.deepEqual(
    rows.map((r) => r.reason || r.file.arch),
    ['x64', 'arm64', 'arch', 'aux', 'x64', 'conflict', 'x64', 'arm64', 'os', 'arch', 'arch'],
  )
  assert.equal(rows[7].file.kind, 'portable')
  for (const [name, count, has] of [
    ['ShareX', 1, 'zip'],
    ['git', 4, 'arch'],
    ['obs-studio', 3, 'aux'],
    ['notepad-plus-plus', 3, 'unknown'],
  ]) {
    const data = JSON.parse(fs.readFileSync('tests/fixtures/' + name + '.json'))
    const parsed = analyze(repository(data.html_url).repo, data)
    assert.equal(parsed.filter((r) => !r.reason).length, count, name)
    assert(
      parsed.some((r) => r.reason === has),
      name,
    )
  }
})
test('T06 exact patterns, aliases, fixed names, no cross-product fallback', () => {
  assert.equal(setup[0].pattern, 'PowerToysUserSetup-{version}.0-x64.exe')
  const [first, other] = resolve(repo, settings().buttons, release())
  assert.equal(first.name, 'PowerToysUserSetup-0.104.1.0-x64.exe')
  assert.equal(other.arch, 'arm64')
  assert.equal(lib.infer('App-x64.exe', 'v1.2'), 'App-x64.exe')
  assert(lib.matches({ arch: 'x64', pattern: 'App-{tag}-{arch}.exe' }, 'v1.2', 'app-v1.2-amd64.exe'))
  assert.throws(() => resolve(repo, settings().buttons, release('2.0', ['Other-x64.exe'])), {
    code: 'MISSING_ASSET',
  })
})
test('T07 / T08 deterministic renderer in six styles', () => {
  for (const style of lib.styles)
    for (const language of ['ru', 'en']) {
      const c = { ...settings(), style, language }
      if (style === 'custom')
        c.custom = { shape: 'card', width: 260, height: 58, radius: 14, logo: 'dl', color: '#5533dd' }
      const state = lib.view(config(c, repo))
      const make = () => lib.block(state, setup, demo.tag_name, demo.html_url)
      const result = make()
      assert.deepEqual(result, make())
      for (const f of setup) assert(result.markdown.includes(f.url))
      for (const path in result.bundle) {
        assert(result.markdown.includes(path))
        assert(!/<script|onload=|foreignObject/i.test(result.bundle[path]))
      }
    }
})
test('T12 incomplete, ambiguous or nonstable release never substitutes a file', () => {
  const r = release()
  for (const key of ['prerelease', 'draft'])
    assert.throws(() => resolve(repo, settings().buttons, { ...r, [key]: true }), { code: 'NO_RELEASE' })
  const names = r.assets.map((a) => a.name)
  const dup = release('0.104.1', [...names, names[0].toUpperCase()])
  assert.throws(() => resolve(repo, settings().buttons, dup), { code: 'AMBIGUOUS' })
  r.assets[0].state = 'starter'
  assert.throws(() => resolve(repo, settings().buttons, r), { code: 'MISSING_ASSET' })
})
test('T13 preserve BOM, CRLF and code samples, reject invalid markers', () => {
  const code = '~~~html\n' + marker + '\n~~~\n'
  assert.equal(
    lib.replaceBlock(original, marker.replace('old', 'new\nline')),
    original.replace('old', 'new\r\nline'),
  )
  assert.equal(lib.replaceBlock(code + marker, 'OK'), code + 'OK')
  for (const md of [code, marker + marker, lib.END + '\n' + lib.START, lib.START, 'text ' + marker])
    assert.throws(() => lib.replaceBlock(md, 'next'), { code: 'BAD_MARKERS' })
})
test('T16 and T17 strict settings, escaping, PNG, YAML and permission failures', async () => {
  const c = settings()
  for (const d of [
    { readme: '../foo' },
    { schemaVersion: 2 },
    { repository: 'a/b' },
    { mode: 'pr' },
    { buttons: [c.buttons[0], c.buttons[0]] },
    { buttons: [{ ...c.buttons[0], pattern: '../{arch}.exe' }] },
    { extra: 1 },
  ]) {
    assert.throws(() => config({ ...c, ...d }, repo, 'commit'), { code: 'BAD_CONFIG' })
  }
  const bytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  )
  lib.checkPNG(bytes)
  bytes[31] ^= 4
  assert.throws(() => lib.checkPNG(bytes), { code: 'BAD_CONFIG' })
  assert(!lib.block(lib.view(c), setup, '<script>', 'x"y').markdown.includes('<script>'))
  assert(
    !lib.belongs(repo, demo.tag_name, { ...demo.assets[0], browser_download_url: 'https://example.org/a' }),
  )
  for (const mode of ['commit', 'pr']) {
    const raw = lib.workflow(mode),
      w = parse(raw)
    assert.deepEqual(w.on.release.types, ['published', 'released'])
    assert.equal(w.concurrency.group, 'whereismyexe-update')
    assert.match(w.jobs.sync.steps[0].uses, /^cuk3\/WhereIsMyEXE@[0-9a-f]{40}$/)
    assert.equal(w.permissions['pull-requests'], mode === 'pr' ? 'write' : undefined)
    assert(!raw.includes('secrets.'))
  }
  assert.equal(parse(fs.readFileSync('action.yml', 'utf8')).runs.using, 'node24')
  for (const [path, code] of [
    ['/git/trees', 'WRITE_DENIED'],
    ['/pulls', 'PR_DISABLED'],
  ]) {
    const api = apiFor(async () => new Response('denied', { status: 403 }))
    await assert.rejects(api.call('/repos/' + repo + path, 'POST', {}), { code })
  }
})
