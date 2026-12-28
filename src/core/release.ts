export type Arch = 'x64' | 'arm64'
export type Rule = {
  arch: Arch
  format: 'exe' | 'msi' | 'zip'
  kind: 'installer' | 'portable' | 'archive'
  scope: 'user' | 'machine' | 'file'
  pattern: string
}
export type Asset = { id: number; name: string; browser_download_url: string; size: number; state: string }
export type Release = {
  id: number
  tag_name: string
  html_url: string
  prerelease: boolean
  draft: boolean
  assets: Asset[]
}
export type Picked = Rule & { name: string; url: string; size: number; id: number }
export type Result = { name: string; reason?: string; file?: Picked; manual?: boolean }
export class Failure extends Error {
  code: string
  constructor(code: string, info: string) {
    super(info)
    this.code = code
  }
}
export function fail(code: string, info: string): never {
  throw new Failure(code, info)
}
export const safeText = (t: unknown) =>
  typeof t === 'string' && !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069\\]/.test(t)
export function repository(input: string) {
  const bad = () => fail('BAD_URL', 'Use https://github.com/owner/repo or owner/repo')
  let text = input.trim()
  if (!safeText(text) || text.length > 2048 || /\/\.\.?\//.test(text)) return bad()
  if (!/^https:\/\//i.test(text)) text = 'https://github.com/' + text
  let u: URL
  try {
    u = new URL(text)
  } catch {
    return bad()
  }
  if (u.origin !== 'https://github.com' || u.username || u.password) return bad()
  const m = u.pathname.match(
    /^\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,104})(?:\/releases(?:\/latest|\/tag\/(.+?))?)?\/?$/,
  )
  if (!m) return bad()
  const project = m[2].replace(/\.git$/i, '')
  if (!project || /^\.+$/.test(project) || project.length > 100) return bad()
  let tag = ''
  try {
    tag = decodeURIComponent(m[3] || '')
  } catch {
    return bad()
  }
  if (!safeText(tag) || tag.length > 255 || tag.split('/').some((s) => s === '.' || s === '..')) return bad()
  return { repo: m[1] + '/' + project, tag }
}
export function belongs(repo: string, tag: string, a: Asset) {
  try {
    const u = new URL(a.browser_download_url)
    const base = '/' + repo + '/releases/download/'
    if (
      u.origin !== 'https://github.com' ||
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      !u.pathname.startsWith(base)
    )
      return false
    const path = u.pathname.slice(base.length),
      i = path.lastIndexOf('/')
    return (
      i > 0 &&
      decodeURIComponent(path.slice(0, i)) === tag &&
      decodeURIComponent(path.slice(i + 1)) === a.name &&
      safeText(a.name) &&
      !a.name.includes('/') &&
      a.name.length <= 255 &&
      a.browser_download_url === u.href
    )
  } catch {
    return false
  }
}
const version = (tag: string) => tag.replace(/^v(?=\d)/i, '')
export function infer(name: string, tag: string) {
  const v = version(tag)
  if (!/\d/.test(v) || /[{}]/.test(v)) return name
  for (const key of new Set([tag, v])) {
    const i = name.indexOf(key)
    if (
      i < 0 ||
      name.lastIndexOf(key) !== i ||
      /\d/.test(name[i - 1] || '') ||
      /\d/.test(name[i + key.length] || '')
    )
      continue
    if (!/[.]/.test(key) && key === v) continue
    return name.slice(0, i) + (key !== v ? '{tag}' : '{version}') + name.slice(i + key.length)
  }
  return name
}
const alias: Record<Arch, string[]> = {
  x64: ['x64', 'amd64', 'x86_64', 'x86-64', 'win64', '64-bit'],
  arm64: ['arm64', 'aarch64'],
}
export function matches(rule: Rule, tag: string, name: string) {
  return alias[rule.arch].some((arch) => {
    const rendered = rule.pattern.replace(/\{(tag|version|arch)\}/g, (_, key) =>
      key === 'tag' ? tag : key === 'arch' ? arch : version(tag),
    )
    return rendered.toLowerCase() === name.toLowerCase()
  })
}
export function analyze(repo: string, r: Release): Result[] {
  if (!r || !r.tag_name || !safeText(r.tag_name) || !Array.isArray(r.assets))
    fail('NO_RELEASE', 'Invalid release metadata')
  return r.assets.map((a) => {
    const name = a.name,
      n = name.toLowerCase()
    const skip = (reason: string) => ({ name, reason })
    if (
      !Number.isSafeInteger(a.id) ||
      a.id <= 0 ||
      a.state !== 'uploaded' ||
      !Number.isSafeInteger(a.size) ||
      a.size <= 0
    )
      return skip('upload')
    if (!belongs(repo, r.tag_name, a)) return skip('url')
    if (!/\.(exe|msi|zip)$/.test(n)) return skip('format')
    const parts = n.replace(/x86[_-]64/g, 'x64').split(/[^a-z0-9]+/)
    if (
      parts.some((t) =>
        /^(source|src|sources|debug|symbols?|pdbs?|policy|grouppolicy\w*|checksum\w*|sha\d+|signature|update|updater|delta|checksums|sdk|uninstall\w*|unins\d+|patch|headers|sbom|tools|drivers?|resources|locales?|langpacks?|updates?)$/.test(
          t,
        ),
      )
    )
      return skip('aux')
    if (
      parts.some((t) =>
        /^(osx|darwin|linux\w*|mac|macos\w*|android|ios|ubuntu|freebsd|debian|musl|gnu)$/.test(t),
      )
    )
      return skip('os')
    if (
      /(?:^|[^a-z0-9])32[-_]bit(?:$|[^a-z0-9])/.test(n) ||
      parts.some((t) => /^(ia32|i[3-6]86|x86|win32|arm32|armv[5-8]\w*|arm|riscv\w*|ppc\w*)$/.test(t))
    )
      return skip('arch')
    const x =
      /(?:^|[^a-z0-9])(?:win(?:dows)?[-_.]?)?(?:x64|x86[_-]64|amd64|win64|64-bit)(?:$|[^a-z0-9])/.test(n)
    const arm = /(?:^|[^a-z0-9])(?:win(?:dows)?[-_.]?)?(?:arm64|aarch64)(?:$|[^a-z0-9])/.test(n)
    if (x && arm) return skip('conflict')
    const fmt = n.split('.').pop() as Rule['format']
    const win =
      fmt !== 'zip' ||
      parts.some((t) => /^(win|win64|windows|winx64|winarm64|windowsx64|windowsarm64)$/.test(t))
    const user = /usersetup|per[-_.]?user|(?:^|[-_.])user(?:[-_.]|$)/.test(n)
    const machine =
      /machinesetup|machine[-_.]?wide|all[-_.]?users?|systemsetup|(?:^|[-_.])(system|machine)(?:[-_.]|$)/.test(
        n,
      )
    if (user && machine) return skip('conflict')
    const scope = user ? 'user' : machine || /^powerToysSetup-/i.test(name) ? 'machine' : 'file'
    const portable = /portable|\.7z\.exe$/.test(n)
    const file: Picked = {
      arch: arm ? 'arm64' : 'x64',
      format: fmt,
      scope,
      kind: portable ? 'portable' : fmt === 'zip' ? 'archive' : 'installer',
      pattern: infer(name, r.tag_name),
      name,
      url: a.browser_download_url,
      id: a.id,
      size: a.size,
    }
    if (!x && !arm) return { ...skip('unknown'), manual: true, file }
    if (!win) return { ...skip('zip'), manual: true, file }
    return { name, file }
  })
}
export function resolve(repo: string, buttons: Rule[], r: Release): Picked[] {
  if (r.draft || r.prerelease) fail('NO_RELEASE', 'Expected stable Latest release')
  const rows = analyze(repo, r),
    used = new Set<number>()
  return buttons.map((b) => {
    const hits = rows.filter((t) => t.file && matches(b, r.tag_name, t.name))
    if (hits.length !== 1)
      fail(
        hits.length ? 'AMBIGUOUS' : 'MISSING_ASSET',
        b.arch + ' · ' + b.pattern + ' · matches: ' + hits.length,
      )
    const { file: f, reason } = hits[0]
    if (
      !f ||
      used.has(f.id) ||
      (reason !== 'unknown' && f.arch !== b.arch) ||
      b.format !== f.format ||
      b.scope !== f.scope ||
      b.kind !== f.kind
    )
      fail('AMBIGUOUS', 'Review rule for ' + b.arch)
    used.add(f.id)
    return { ...f, ...b }
  })
}
export function ruleFor(f: Picked): Rule {
  const { arch, format, kind, scope, pattern } = f
  return { arch, format, kind, scope, pattern }
}
export const isVersioned = (s: string) => /\{(version|tag)\}/.test(s)
export function family(f: Picked) {
  return f.pattern.toLowerCase().replace(/x86[_-]64|x64|arm64|amd64|aarch64|win64|64-bit/g, '{arch}')
}
