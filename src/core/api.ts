import { repository, type Release, fail, Failure } from './release.ts'
type RequestOpts = {
  signal?: AbortSignal
  token?: string
  fetcher?: typeof fetch
  sleep?: (n: number) => Promise<void>
}
const pause = (n: number) => new Promise<void>((ok) => setTimeout(ok, n))
export class Github {
  settings: RequestOpts
  constructor(options: RequestOpts = {}) {
    this.settings = options
  }
  async call(path: string, method = 'GET', data?: any, optional = false): Promise<any> {
    const { signal, token, fetcher = fetch, sleep = pause } = this.settings
    if (!path.startsWith('/repos/') || path.includes('..' + '/')) fail('BAD_URL', 'Invalid REST path')
    for (let i = 0; ; i++) {
      signal?.throwIfAborted()
      let r: Response
      try {
        const deadline = AbortSignal.timeout(15000)
        r = await fetcher('https://api.github.com' + path, {
          method,
          signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
          credentials: 'omit',
          cache: 'no-store',
          redirect: token ? 'error' : 'follow',
          headers: {
            Accept: 'application/vnd.github+json',
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
            ...(data ? { 'Content-Type': 'application/json' } : {}),
          },
          body: data ? JSON.stringify(data) : undefined,
        })
      } catch {
        signal?.throwIfAborted()
        if (i < 2 && method === 'GET') {
          await sleep(600 * (i + 1))
          continue
        }
        return fail(
          'NETWORK',
          method === 'GET'
            ? 'GitHub unreachable'
            : 'Write result unknown. Inspect the branch before retrying.',
        )
      }
      if (r.ok) {
        if (r.status === 204) return null
        try {
          return await r.json()
        } catch {
          return fail('NETWORK', 'Incomplete GitHub response')
        }
      }
      if (r.status === 404 && optional) return null
      if (r.status >= 500 && i < 2 && method === 'GET') {
        await sleep(600 * (i + 1))
        continue
      }
      const remain = r.headers.get('x-ratelimit-remaining'),
        retry = Number(r.headers.get('retry-after')),
        reset = Number(r.headers.get('x-ratelimit-reset'))
      if (
        r.status === 429 ||
        (r.status === 403 &&
          (remain === '0' || retry || (await r.text()).toLowerCase().includes('rate limit')))
      ) {
        const epoch = retry ? Date.now() + retry * 1000 : reset * 1000
        return fail('RATE_LIMIT', epoch ? new Date(epoch).toISOString() : 'GitHub API')
      }
      if (method !== 'GET') {
        if (r.status === 409 || (r.status === 422 && path.includes('/git/refs')))
          fail('STALE_INPUT', 'Check branch head or branch rules')
        fail(
          path.includes('/pulls') ? 'PR_DISABLED' : 'WRITE_DENIED',
          'HTTP ' + r.status + ' · check permissions and branch protection',
        )
      }
      if (r.status === 404)
        fail(path.includes('/releases/') ? 'NO_RELEASE' : 'REPO_UNAVAILABLE', 'GitHub HTTP 404')
      return fail('NETWORK', 'GitHub HTTP ' + r.status)
    }
  }
  async info(repo: string) {
    const value = await this.call('/repos/' + repo)
    if (value.private || repository(value.full_name).repo !== value.full_name || !value.default_branch)
      fail('REPO_UNAVAILABLE', 'Public GitHub projects only')
    return value
  }
  async assets(repo: string, r: Release): Promise<Release> {
    if (
      !Number.isSafeInteger(r.id) ||
      !r.html_url?.startsWith('https://github.com/' + repo + '/releases/tag/') ||
      !r.tag_name ||
      repository(r.html_url).repo !== repo ||
      repository(r.html_url).tag !== r.tag_name
    )
      fail('NO_RELEASE', 'Release URL mismatch')
    const assets: Release['assets'] = []
    for (let page = 1; page <= 10; page++) {
      const rows = await this.call(
        '/repos/' + repo + '/releases/' + r.id + '/assets?per_page=100&page=' + page,
      )
      if (!Array.isArray(rows)) fail('NETWORK', 'Incomplete asset list')
      assets.push(...rows)
      if (rows.length < 100) {
        if (new Set(assets.map((a) => a.id)).size !== assets.length)
          fail('STALE_INPUT', 'Release changed while paging')
        return { ...r, assets }
      }
    }
    return fail('NETWORK', 'Asset list exceeds safe pagination limit')
  }
  async release(repo: string, tag = ''): Promise<Release> {
    const r = await this.call(
      '/repos/' + repo + '/releases/' + (tag ? 'tags/' + encodeURIComponent(tag) : 'latest'),
    )
    if (r.draft || (!tag && r.prerelease) || (tag && r.tag_name !== tag))
      fail('NO_RELEASE', 'Requested release unavailable')
    return this.assets(repo, r)
  }
  async previous(repo: string, current: Release): Promise<Release | null> {
    const path = '/repos/' + repo + '/releases?per_page=100&page='
    for (let page = 1; page <= 10; page++) {
      const list = await this.call(path + page)
      const prev = list.find((r: Release) => r.id !== current.id && !r.prerelease && !r.draft)
      if (prev) return this.assets(repo, prev)
      if (list.length < 100) return null
    }
    throw new Failure('NETWORK', 'Too many releases to compare')
  }
}
