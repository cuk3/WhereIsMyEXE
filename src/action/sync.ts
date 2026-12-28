import { createHash } from 'node:crypto'
import { Github } from '../core/api.ts'
import { CFG, README, PNG, config, checkPNG } from '../core/config.ts'
import { block, replaceBlock, view, type Content } from '../core/render.ts'
import { managedPath, repository, fail, resolve, Failure, type Release } from '../core/release.ts'
const branch = 'whereismyexe/update'
const signature = 'WhereIsMyEXE: update download buttons'
const bot = 'github-actions[bot]'
type NodeEntry = { path: string; sha: string; mode: string; type: string }
type Revision = {
  sha: string
  tree: string
  files: Map<string, NodeEntry>
  message: string
  parents: string[]
  author: string
}
type Options = {
  repo: string
  mode: string
  check: boolean
  eventId?: number
  wait?: (ms: number) => Promise<void>
}
const urlSegment = (s: string) => s.split('/').map(encodeURIComponent).join('/')
const id = (s: string) => (/^[a-f0-9]{40}$/.test(s) ? s : fail('STALE_INPUT', 'Unexpected git object ID'))
function fingerprint(r: Release) {
  return JSON.stringify([
    r.id,
    r.tag_name,
    r.assets.map((a) => [a.id, a.name, a.size, a.state, a.browser_download_url]).sort(),
  ])
}
export async function sync(api: Github, opts: Options) {
  const { repo, mode, check } = opts
  if (!['commit', 'pr'].includes(mode) || repository(repo).repo !== repo) fail('BAD_CONFIG', 'Invalid target')
  const root = '/repos/' + repo
  const get = (p: string, optional = false) => api.call(root + p, 'GET', undefined, optional)
  const write = (p: string, body: any, method = 'POST') => {
    if (check) fail('WRITE_DENIED', 'Dry run')
    return api.call(root + p, method, body)
  }
  const head = async (name: string, optional = false) => {
    const ref = await get('/git/ref/heads/' + urlSegment(name), optional)
    if (!ref && optional) return ''
    return id(ref?.object?.sha)
  }
  async function revision(sha: string): Promise<Revision> {
    const c = await get('/git/commits/' + id(sha))
    const files = new Map<string, NodeEntry>()
    async function read(tree: string, dir = '') {
      const value = await get('/git/trees/' + id(tree))
      if (value.truncated) fail('BAD_CONFIG', 'Git tree too large')
      for (const row of value.tree as NodeEntry[]) {
        const path = dir + row.path
        if (!dir && ['.github', 'whereismyexe'].includes(row.path)) {
          if (row.type !== 'tree' || row.mode !== '040000')
            fail('BAD_CONFIG', 'Expected regular directory ' + row.path)
          await read(row.sha, row.path + '/')
        } else if ([CFG, README, PNG].includes(path) || managedPath(path)) {
          if (row.type !== 'blob' || row.mode !== '100644')
            fail('BAD_CONFIG', 'Expected regular file ' + path)
          files.set(path, row)
        }
      }
    }
    await read(c.tree.sha)
    return {
      sha,
      tree: c.tree.sha,
      files,
      message: c.message,
      parents: c.parents.map((p: any) => p.sha),
      author: c.author.email,
    }
  }
  async function blob(rev: Revision, path: string) {
    const row = rev.files.get(path)
    if (!row) return fail('BAD_CONFIG', 'Missing ' + path)
    const b = await get('/git/blobs/' + id(row.sha))
    if (b.encoding !== 'base64' || b.size > 2097152) fail('BAD_CONFIG', 'Expected small file: ' + path)
    const data = Buffer.from(b.content, 'base64')
    if (data.length !== b.size) fail('NETWORK', 'Incomplete file')
    return data
  }
  async function read(rev: Revision, path: string) {
    const data = await blob(rev, path)
    const text = data.toString('utf8')
    if (!Buffer.from(text).equals(data)) fail('BAD_CONFIG', 'Expected UTF-8: ' + path)
    return text
  }
  async function diff(rev: Revision, desired: Content) {
    const changed: Content = {}
    for (const [path, value] of Object.entries(desired)) {
      // The Git tree already contains the blob IDs. Avoid one API request per SVG.
      const hash = createHash('sha1')
        .update('blob ' + Buffer.byteLength(value) + '\0')
        .update(value)
        .digest('hex')
      if (rev.files.get(path)?.sha !== hash) changed[path] = value
    }
    return changed
  }
  async function attempt() {
    const info = await api.info(repo)
    const main = info.default_branch
    if (info.full_name !== repo || main === branch) fail('BAD_CONFIG', 'Check repository/default branch')
    const base = await revision(await head(main))
    let parsed
    try {
      parsed = JSON.parse(await read(base, CFG))
    } catch (e) {
      if (e instanceof Failure) throw e
      fail('BAD_CONFIG', 'Invalid JSON in ' + CFG)
    }
    const c = config(parsed, repo, mode)
    const original = await read(base, README)
    replaceBlock(original, 'check')
    let image = ''
    if (c.custom?.logo === 'upload') {
      const bytes = await blob(base, PNG)
      checkPNG(bytes)
      image = 'data:image/png;base64,' + bytes.toString('base64')
    }
    const wait = opts.wait || ((ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)))
    const delays = [15000, 45000, 120000]
    let r: Release, picked
    for (let i = 0; ; i++) {
      try {
        r = await api.release(repo)
        if (opts.eventId && opts.eventId !== r.id && i < delays.length) {
          await wait(delays[i])
          continue
        }
        picked = resolve(repo, c.buttons, r)
        break
      } catch (e) {
        if (
          !(e instanceof Failure) ||
          !['NO_RELEASE', 'MISSING_ASSET'].includes(e.code) ||
          i >= delays.length
        )
          throw e
        await wait(delays[i])
      }
    }
    const result = block(view(c, image), picked, r.tag_name, r.html_url)
    const desired: Content = { ...result.bundle, [README]: replaceBlock(original, result.markdown) }
    let changes = await diff(base, desired)
    const report = {
      tag: r.tag_name,
      files: picked.map((f) => f.name),
      paths: Object.keys(changes),
      note: opts.eventId && opts.eventId !== r.id ? 'Event is not Latest. Reconciled current Latest.' : '',
    }
    if (!report.paths.length || check)
      return { ...report, status: report.paths.length ? 'check' : 'unchanged', url: r.html_url }
    const prMode = mode === 'pr',
      target = prMode ? branch : main
    const listPR = async () => {
      const q = await get('/pulls?state=open&head=' + encodeURIComponent(repo.split('/')[0] + ':' + branch))
      if (
        q.length > 1 ||
        (q.length && (q[0].base.ref !== main || q[0].head.repo.full_name !== repo || q[0].user.login !== bot))
      )
        fail('BRANCH_DIVERGED', 'Unexpected PR owner, target or duplicate')
      return q[0]
    }
    const pr = prMode ? await listPR() : null
    const prev = prMode ? await head(branch, true) : base.sha
    const parents = [base.sha]
    if (pr && (!prev || pr.head.sha !== prev)) fail('STALE_INPUT', 'PR advanced')
    if (prMode && prev && prev !== base.sha) {
      const remote = await revision(prev)
      if (
        remote.message.split('\n')[0] !== signature ||
        (!remote.author.endsWith('+' + bot + '@users.noreply.github.com') &&
          remote.author !== bot + '@users.noreply.github.com')
      )
        fail('BRANCH_DIVERGED', 'Manual change in ' + branch)
      if (!pr) {
        const history = await get(
          '/pulls?state=closed&head=' + encodeURIComponent(repo.split('/')[0] + ':' + branch) + '&per_page=1',
        )
        if (!history[0]?.merged_at || history[0]?.head.sha !== prev)
          fail('BRANCH_DIVERGED', 'Review stale ' + branch + ' before retrying')
      }
      if (pr) {
        if (!remote.parents.includes(base.sha))
          fail(
            'BRANCH_DIVERGED',
            'Base changed during PR. Review and close the outdated PR, then remove its dedicated branch and re-run.',
          )
        if (!Object.keys(await diff(remote, desired)).length)
          return { ...report, status: 'unchanged', url: pr.html_url }
      }
      parents.push(prev)
    }
    if (
      (await head(main)) !== base.sha ||
      (prMode && (await head(branch, true)) !== prev) ||
      fingerprint(r) !== fingerprint(await api.release(repo))
    )
      fail('STALE_INPUT', 'Branch or release changed')
    const tree = await write('/git/trees', {
      base_tree: base.tree,
      tree: Object.entries(changes).map(([path, content]) => ({
        path,
        mode: '100644',
        type: 'blob',
        content,
      })),
    })
    const commit = await write('/git/commits', {
      tree: id(tree.sha),
      parents,
      message: signature + '\n\nRelease ID ' + r.id,
    })
    const sha = id(commit.sha)
    if ((await head(main)) !== base.sha || (prMode && (await head(target, true)) !== prev))
      fail('STALE_INPUT', 'Branch changed before writing')
    if (prev) await write('/git/refs/heads/' + urlSegment(target), { sha, force: false }, 'PATCH')
    else await write('/git/refs', { ref: 'refs/heads/' + target, sha })
    let url = 'https://github.com/' + repo + '/commit/' + sha
    try {
      const actual = await revision(sha)
      if ((await head(target)) !== sha || Object.keys(await diff(actual, desired)).length)
        throw Error('mismatch')
    } catch {
      fail('VERIFY_FAILED', 'Inspect ' + url)
    }
    if (prMode) {
      const updated =
        pr ||
        (await write('/pulls', {
          base: main,
          head: branch,
          title: signature,
          body: 'One set of download buttons for the latest stable release. Review the links and image changes.',
        }))
      url = updated.html_url
    }
    return { ...report, url, status: prMode ? 'pr' : 'committed', sha }
  }
  try {
    return await attempt()
  } catch (e) {
    if (e instanceof Failure && e.code === 'STALE_INPUT') return attempt()
    throw e
  }
}
