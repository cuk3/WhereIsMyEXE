import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import lib from '../.build/library.cjs'
import { repo, settings, original, release } from './shared.mjs'
function makeRepo(t, mode = 'commit', cfg = settings(mode), readme = original) {
  const dir = mkdtempSync(join(tmpdir(), 'whereismyexe-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim()
  git('init', '-q', '-b', 'trunk')
  git('config', 'user.name', 'Local test')
  git('config', 'user.email', 'test@example.invalid')
  git('config', 'core.autocrlf', 'false')
  mkdirSync(join(dir, '.github'))
  writeFileSync(join(dir, lib.CFG), JSON.stringify(cfg))
  writeFileSync(join(dir, lib.README), readme)
  writeFileSync(join(dir, 'other.txt'), 'user data')
  git('add', '.')
  git('commit', '-qm', 'Initial')
  return { dir, git }
}
test('T09 / T10 / T13 preview, apply and repeat in a temporary Git repository', (t) => {
  const { dir, git } = makeRepo(t)
  const fixture = join(dir, '.git', 'fixture.json')
  const run = (...opts) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [resolve('scripts/preview.mjs'), '--root', dir, '--fixture', fixture, ...opts],
        { encoding: 'utf8' },
      ),
    )
  writeFileSync(fixture, JSON.stringify(release()))
  assert.equal(run().changed.length, 5)
  assert.equal(git('status', '--porcelain'), '')
  assert.equal(run('--apply').status, 'applied')
  git('add', '.')
  git('commit', '-qm', 'Update')
  assert.equal(run('--apply').status, 'unchanged')
  assert.equal(git('status', '--porcelain'), '')
  writeFileSync(fixture, JSON.stringify(release('0.104.2')))
  assert.equal(run('--apply').changed.length, 5)
  const text = readFileSync(join(dir, lib.README), 'utf8')
  assert(text.startsWith('\uFEFF# My project\r\n\r\n'))
  assert(text.endsWith('\r\n\r\nbottom  '))
  assert(!text.includes('0.104.1') && text.includes('0.104.2'))
  assert.equal(readFileSync(join(dir, 'other.txt'), 'utf8'), 'user data')
})
// Git Data API contract with real local Git objects, isolated refs and an in-memory PR queue.
function harness(t, mode = 'commit', cfg, readme) {
  const { dir, git } = makeRepo(t, mode, cfg, readme)
  const root = '/repos/' + repo,
    bot = 'github-actions[bot]',
    branch = 'whereismyexe/update'
  const state = { writes: [], prs: [], r: release(), waits: [], bump: 0 }
  const head = (n) => git('rev-parse', n)
  const api = {
    info: async () => ({ full_name: repo, default_branch: 'trunk' }),
    release: async () => state.r,
    async call(path, method, body, optional) {
      const p = path.slice(root.length),
        last = p.split('/').at(-1)
      if (method === 'GET') {
        if (p.startsWith('/git/ref/heads/')) {
          const name = p.slice('/git/ref/heads/'.length)
          if (optional && !git('branch', '--list', name)) return null
          return { object: { sha: head(name) } }
        }
        if (p.startsWith('/git/commits/')) {
          const parents = git('show', '-s', '--format=%P', last)
            .split(' ')
            .filter(Boolean)
            .map((sha) => ({ sha }))
          const message = git('show', '-s', '--format=%B', last)
          const email = message.startsWith('WhereIsMyEXE')
            ? '41898282+' + bot + '@users.noreply.github.com'
            : 'local@example.invalid'
          return { tree: { sha: head(last + '^{tree}') }, parents, message, author: { email } }
        }
        if (p.startsWith('/git/trees/')) {
          const rows = git('ls-tree', last)
            .split('\n')
            .map((s) => {
              const [mode, type, sha, path] = s.split(/\s+/)
              return { mode, type, sha, path }
            })
          return { tree: rows }
        }
        if (p.startsWith('/git/blobs/')) {
          const data = execFileSync('git', ['cat-file', 'blob', last], { cwd: dir })
          return { size: data.length, encoding: 'base64', content: data.toString('base64') }
        }
        if (p.startsWith('/pulls?')) return state.prs
      } else {
        state.writes.push(p)
        if (p === '/git/trees') {
          git('read-tree', body.base_tree)
          for (const row of body.tree) {
            assert(row.path === lib.README || lib.managedPath(row.path))
            const sha = execFileSync('git', ['hash-object', '-w', '--stdin'], {
              cwd: dir,
              input: row.content,
              encoding: 'utf8',
            }).trim()
            git('update-index', '--add', '--cacheinfo', row.mode + ',' + sha + ',' + row.path)
          }
          return { sha: git('write-tree') }
        }
        if (p === '/git/commits') {
          if (state.bump > 0) {
            state.bump--
            git(
              'update-ref',
              'refs/heads/trunk',
              git('commit-tree', head('trunk^{tree}'), '-p', head('trunk'), '-m', 'Concurrent edit'),
            )
          }
          return {
            sha: git('commit-tree', body.tree, ...body.parents.flatMap((x) => ['-p', x]), '-m', body.message),
          }
        }
        if (p === '/git/refs' || p.startsWith('/git/refs/heads/')) {
          const ref = body.ref || p.slice('/git/'.length)
          if (!body.ref) {
            assert.equal(body.force, false)
            git('merge-base', '--is-ancestor', ref, body.sha)
          }
          git('update-ref', ref, body.sha)
          if (state.prs.length) state.prs[0].head.sha = body.sha
          return {}
        }
        if (p === '/pulls') {
          const pr = {
            user: { login: bot },
            head: { sha: head(branch), repo: { full_name: repo } },
            base: { ref: body.base },
            html_url: 'https://github.com/' + repo + '/pull/1',
          }
          state.prs.push(pr)
          return pr
        }
      }
      throw Error('Unhandled ' + p)
    },
  }
  const run = (opts = {}) =>
    lib.sync(api, { repo, mode, check: false, wait: async (ms) => state.waits.push(ms), ...opts })
  return { dir, git, state, head, run }
}
test('T09 / T10 / T14 target trunk, retry on base change, one atomic commit, repeat without writes', async (t) => {
  const { git, run, head, state } = harness(t)
  assert.equal((await run({ check: true })).status, 'check')
  assert.equal(state.writes.length, 0)
  state.bump = 1
  const result = await run({ eventId: 1234 })
  assert.equal(result.status, 'committed')
  assert(result.note.includes('Latest'))
  assert.equal(head('trunk'), result.sha)
  assert.equal(git('show', 'trunk^:other.txt'), 'user data')
  assert.equal(git('log', '-1', '--format=%s', 'trunk^'), 'Concurrent edit')
  assert.equal(git('diff', '--name-only', 'trunk^', 'trunk').split('\n').length, 5)
  const count = state.writes.length
  assert.equal((await run()).status, 'unchanged')
  assert.equal(state.writes.length, count)
})
test('T11 / T16 missing architecture, late upload and mode mismatch', async (t) => {
  const { state, run, head } = harness(t)
  const before = head('trunk')
  const late = state.r.assets.pop()
  await assert.rejects(run(), { code: 'MISSING_ASSET', message: /arm64/ })
  assert.deepEqual(state.waits, [15000, 45000, 120000])
  assert.equal(head('trunk'), before)
  await assert.rejects(run({ mode: 'pr' }), { code: 'BAD_CONFIG' })
  assert.equal(state.writes.length, 0)
  const result = await run({ wait: async () => state.r.assets.push(late) })
  assert.equal(result.status, 'committed')
})
test('T15 one PR, no extra commit, protect human changes', async (t) => {
  const { state, run, head, git } = harness(t, 'pr')
  const base = head('trunk')
  const first = await run()
  assert.equal(first.status, 'pr')
  assert.equal((await run()).status, 'unchanged')
  state.r = release('0.104.2')
  const next = await run()
  assert.notEqual(first.sha, next.sha)
  assert.equal(next.url, first.url)
  assert.equal(state.prs.length, 1)
  assert.equal(head('trunk'), base)
  const manual = git('commit-tree', head(next.sha + '^{tree}'), '-p', next.sha, '-m', 'Human edit')
  git('update-ref', 'refs/heads/whereismyexe/update', manual)
  state.prs[0].head.sha = manual
  state.r = release('0.104.3')
  await assert.rejects(run(), { code: 'BRANCH_DIVERGED' })
  assert.equal(head('whereismyexe/update'), manual)
})

test('Cross-platform sync updates chosen slots only, retries are idempotent and a missing target blocks the whole batch', async (t) => {
  const build = (v) =>
    release(
      v,
      [
        'windows-x64.exe',
        'macos-arm64.dmg',
        'linux-x86_64.deb',
        'linux-x86_64.rpm',
        'android-arm64-v8a.apk',
        'ios-arm64.ipa',
      ].map((s) => 'App-' + v + '-' + s),
    )
  const buttons = lib
    .analyze(repo, build('1.0'))
    .map((x) => lib.ruleFor(x.file))
    .filter((f) => !['exe', 'rpm'].includes(f.format))
  const c = { ...settings(), schemaVersion: 2, primary: 'linux-x64-deb', buttons }
  const { state, run, git, head } = harness(t, 'commit', c)
  state.r = build('1.1')
  assert.equal((await run()).paths.length, 9)
  const before = state.writes.length
  assert.equal((await run()).status, 'unchanged')
  assert.equal(state.writes.length, before)
  state.r = build('1.2')
  await run()
  const md = git('show', 'trunk:README.md')
  for (const s of ['macos-arm64.dmg', 'linux-x86_64.deb', 'android-arm64-v8a.apk', 'ios-arm64.ipa'])
    assert(md.includes('/v1.2/App-1.2-' + s))
  assert(!/\.rpm|\.exe|App-1\.1/.test(md))
  assert(md.endsWith('bottom'))
  const sha = head('trunk')
  state.r = build('1.3')
  state.r.assets.pop()
  await assert.rejects(run(), { code: 'MISSING_ASSET', message: /ios-arm64-ipa/ })
  assert.equal(head('trunk'), sha)
})

for (const mode of ['commit', 'pr'])
  for (const schemaVersion of [1, 2])
    test('Schema ' + schemaVersion + ' · ' + mode + ' updates only the marked block and repeats cleanly', async (t) => {
      const fixture = (v) => release(v, ['sample-CLI-' + v + '-windows-x64.exe'])
      const rule = lib.ruleFor(lib.analyze(repo, fixture('1.0'))[0].file)
      if (schemaVersion === 1) delete rule.platform
      const cfg = { ...settings(mode), schemaVersion, buttons: [rule], primary: lib.slot(rule) }
      const before = '\uFEFF# My project\r\n~~~md\r\n' + lib.START + '\r\n' + lib.END + '\r\n~~~\r\n'
      const after = '\r\n\r\n[Optional credit](https://github.com/cuk3)\r\nfooter  '
      const readme = before + lib.START + '\r\nold\r\n' + lib.END + after
      const { dir, state, run } = harness(t, mode, cfg, readme)
      const raw = (branch, name) =>
        execFileSync('git', ['show', branch + ':' + name], { cwd: dir, encoding: 'utf8' })
      const target = mode === 'pr' ? 'whereismyexe/update' : 'trunk'
      for (const version of ['1.1', '1.2']) {
        const r = fixture(version)
        state.r = r
        const result = await run()
        assert.equal(result.status, mode === 'pr' ? 'pr' : 'committed')
        const expected = lib.block(lib.view(cfg), lib.resolve(repo, cfg.buttons, r), r.tag_name, r.html_url)
        assert.equal(raw(target, lib.README), before + expected.markdown.trimEnd().replaceAll('\n', '\r\n') + after)
        assert(!expected.markdown.includes('github.com/cuk3'))
        for (const [path, svg] of Object.entries(expected.bundle)) {
          assert.equal(raw(target, path), svg)
          assert.match(svg, /<text [^>]+>[^<]*CLI[^<]*<\/text>/)
        }
        if (mode === 'pr') assert.equal(raw('trunk', lib.README), readme)
        const writes = state.writes.length
        assert.equal((await run()).status, 'unchanged')
        assert.equal(state.writes.length, writes)
        assert.equal(state.prs.length, mode === 'pr' ? 1 : 0)
      }
    })
