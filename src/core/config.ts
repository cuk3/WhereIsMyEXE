import { slot, supports, fail, repository, safeText, type Rule } from './release.ts'
export const CFG = '.github/whereismyexe.json',
  PNG = '.github/whereismyexe-icon.png',
  README = 'README.md'
export const styles = ['native', 'fluent', 'minimal', 'retro', 'terminal', 'custom'] as const
export type Settings = {
  schemaVersion: 1 | 2
  repository: string
  release: 'latest-stable'
  mode: 'commit' | 'pr'
  readme: 'README.md'
  language: 'en' | 'ru'
  style: (typeof styles)[number]
  primary: string
  showSize: boolean
  showVersion: boolean
  showIcon: boolean
  buttons: Rule[]
  custom?: {
    shape: string
    width: number
    height: number
    radius: number
    color: string
    logo: string
    iconPath?: string
  }
}
function valid(value: unknown, field: string): asserts value {
  if (!value) fail('BAD_CONFIG', 'Check ' + field + ' in ' + CFG)
}
function keys(obj: any, required: string[], optional: string[] = []) {
  valid(obj && typeof obj === 'object' && !Array.isArray(obj), 'object')
  for (const k of required) valid(Object.hasOwn(obj, k), k)
  valid(
    Object.keys(obj).every((k) => required.includes(k) || optional.includes(k)),
    'unexpected property',
  )
}
const int = (n: any, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max
export function config(c: any, repo: string, mode?: string): Settings {
  keys(
    c,
    [
      'schemaVersion',
      'repository',
      'release',
      'mode',
      'readme',
      'style',
      'language',
      'primary',
      'showSize',
      'showVersion',
      'showIcon',
      'buttons',
    ],
    ['custom'],
  )
  valid(
    [1, 2].includes(c.schemaVersion) && c.readme === README && c.release === 'latest-stable',
    'schemaVersion/readme/release',
  )
  valid(c.repository === repo && repository(repo).repo === repo, 'repository')
  valid(['pr', 'commit'].includes(c.mode) && (!mode || mode === c.mode), 'mode')
  valid(styles.includes(c.style) && ['en', 'ru'].includes(c.language), 'style/language')
  for (const k of ['showSize', 'showIcon', 'showVersion']) valid(typeof c[k] === 'boolean', k)
  const multi = c.schemaVersion === 2
  valid(Array.isArray(c.buttons) && int(c.buttons.length, 1, multi ? 32 : 2), 'buttons')
  const seen = new Set<string>()
  for (const b of c.buttons) {
    keys(b, ['arch', 'format', 'kind', 'scope', 'pattern', ...(multi ? ['platform'] : [])])
    valid(
      multi
        ? typeof b.platform === 'string' && supports(b.platform, b.arch, b.format)
        : ['x64', 'arm64'].includes(b.arch) && ['exe', 'zip', 'msi'].includes(b.format),
      'platform/arch/format',
    )
    valid(!seen.has(slot(b)), 'duplicate button')
    seen.add(slot(b))
    valid(
      ['installer', 'portable', 'archive'].includes(b.kind) && ['file', 'user', 'machine'].includes(b.scope),
      'file attributes',
    )
    valid(
      safeText(b.pattern) &&
        b.pattern.length <= 300 &&
        b.pattern.toLowerCase().endsWith('.' + b.format) &&
        !/[{}/*?]/.test(b.pattern.replace(/\{(tag|arch|version)\}/g, '')),
      'pattern',
    )
  }
  if (!multi)
    valid(
      new Set(c.buttons.map((b: Rule) => [b.kind, b.format, b.scope].join('/'))).size === 1,
      'file family',
    )
  valid(c.primary === 'none' || seen.has(c.primary), 'primary')
  valid(c.style === 'custom' || !Object.hasOwn(c, 'custom'), 'custom')
  if (c.style === 'custom') {
    const v = c.custom
    keys(v, ['color', 'logo', 'width', 'height', 'radius', 'shape'], ['iconPath'])
    valid(
      ['card', 'line', 'badge'].includes(v.shape) &&
        int(v.width, 240, 350) &&
        int(v.height, v.shape === 'badge' ? 30 : 48, 90) &&
        int(v.radius, 0, Math.floor(v.height / 2)),
      'dimensions',
    )
    valid(typeof v.color === 'string' && /^#[a-fA-F0-9]{6}$/.test(v.color), 'color')
    valid(
      ['win', 'dl', 'git', 'box', 'upload'].includes(v.logo) &&
        (v.logo === 'upload' ? v.iconPath === PNG : v.iconPath === undefined),
      'logo/iconPath',
    )
  }
  return c
}
export function checkPNG(bytes: Uint8Array) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  valid(
    bytes.length <= 262144 &&
      bytes.length > 48 &&
      dv.getUint32(0) === 0x89504e47 &&
      dv.getUint32(4) === 0x0d0a1a0a,
    'PNG signature',
  )
  valid(
    dv.getUint32(8) === 13 &&
      dv.getUint32(12) === 0x49484452 &&
      int(dv.getUint32(16), 1, 1024) &&
      int(dv.getUint32(20), 1, 1024),
    'PNG dimensions',
  )
  let data = 0
  for (let i = 8; i + 12 <= bytes.length; ) {
    const len = dv.getUint32(i),
      end = i + 8 + len,
      kind = dv.getUint32(i + 4)
    valid(end + 4 <= bytes.length, 'PNG chunk')
    let crc = -1
    for (let j = i + 4; j < end; j++) {
      crc ^= bytes[j]
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
    valid(~crc >>> 0 === dv.getUint32(end), 'PNG checksum')
    if (kind === 0x49444154) data += len
    if (kind === 0x49454e44) {
      valid(data > 0 && len === 0 && end + 4 === bytes.length, 'PNG end')
      return
    }
    i = end + 4
  }
  fail('BAD_CONFIG', 'Incomplete PNG')
}
