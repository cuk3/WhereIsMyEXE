// File suffixes are deliberately explicit. A shared archive suffix alone never identifies an OS.
export const platforms = {
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
  android: 'Android',
  ios: 'iOS',
}
export type Platform = keyof typeof platforms
const archives = ['zip', 'tar.gz', 'tar.xz', 'tar.bz2', 'tar.zst', 'tgz'] as const
export const formats = {
  windows: ['exe', 'msi', 'msix', 'zip'],
  macos: ['dmg', 'pkg', ...archives],
  linux: ['appimage', 'deb', 'rpm', 'flatpak', 'flatpakref', 'pkg.tar.zst', ...archives],
  android: ['apk', 'zip'],
  ios: ['ipa', 'zip'],
} as const
export type Format = (typeof formats)[Platform][number]
export const architectures = {
  windows: ['x64', 'arm64', 'x86', 'universal', 'generic'],
  macos: ['arm64', 'x64', 'universal', 'generic'],
  linux: ['x64', 'arm64', 'x86', 'armv7', 'riscv64', 'universal', 'generic'],
  android: ['arm64', 'armv7', 'x64', 'x86', 'universal', 'generic'],
  ios: ['arm64', 'universal', 'generic'],
} as const
export type Arch = (typeof architectures)[Platform][number]
type Target = { platform?: Platform; arch: Arch; format: Format; name?: string }
export const systems = Object.keys(platforms) as Platform[]
export function supports(p: Platform, a: Arch, f: Format) {
  return (
    Object.hasOwn(platforms, p) &&
    (architectures[p] as readonly string[]).includes(a) &&
    (formats[p] as readonly string[]).includes(f)
  )
}
export const slot = (t: Target) =>
  t.platform ? [t.platform, t.arch, t.format.replaceAll('.', '-')].join('-') : t.arch
export const formatName = (f: Target) =>
  (
    ({
      appimage: 'AppImage',
      flatpak: 'Flatpak',
      flatpakref: 'Flatpakref',
    }) as Partial<Record<Format, string>>
  )[f.format] || (f.format.includes('.') ? f.format : f.format.toUpperCase())
export function archName(f: Target) {
  if (f.platform === 'macos' && f.arch === 'x64') return 'Intel'
  if (f.platform === 'macos' && f.arch === 'arm64') return 'Apple Silicon'
  return {
    x64: 'x64',
    x86: 'x86',
    arm64: 'ARM64',
    armv7: 'ARMv7',
    riscv64: 'RISC-V 64',
    universal: 'Universal',
    generic: '',
  }[f.arch]
}
export const platformName = (f: Target) => platforms[f.platform || 'windows']
// Infer the label from the actual asset on every release, including legacy configurations.
export const isCLI = (f: { name?: string }) => /(?:^|[^a-z0-9])cli(?:$|[^a-z0-9])/i.test(f.name || '')
export const targetName = (f: Target) =>
  [platformName(f), archName(f), isCLI(f) ? 'CLI' : ''].filter(Boolean).join(' ')
export const iconName = (p: Platform) => (p === 'windows' ? 'win' : p)
export const order = (a: Target, b: Target) => {
  const x = a.platform || 'windows',
    y = b.platform || 'windows'
  const rank = (v: readonly string[], k: string) => v.indexOf(k)
  return (
    rank(systems, x) - rank(systems, y) ||
    rank(architectures[x], a.arch) - rank(architectures[y], b.arch) ||
    rank(formats[x], a.format) - rank(formats[y], b.format)
  )
}
export const slots = new Set<string>(['windows-x64', 'windows-arm64'])
for (const platform of systems)
  for (const arch of architectures[platform])
    for (const format of formats[platform]) slots.add(slot({ platform, arch, format }))
export function managedPath(path: string) {
  const name = /^whereismyexe\/([a-z0-9-]+)\.svg$/.exec(path)?.[1]
  return !!name && slots.has(name.replace(/-dark$/, ''))
}
export const aliases: Record<Arch, string[]> = {
  x64: ['x64', 'amd64', 'x86_64', 'x86-64', 'x8664', 'win64', '64-bit', 'intel', 'intel64'],
  arm64: [
    'arm64',
    'aarch64',
    'arm64e',
    'arm-64',
    'arm_64',
    'arm64-v8a',
    'arm64v8',
    'arm64v8a',
    'apple-silicon',
    'applesilicon',
  ],
  x86: ['x86', 'ia32', 'i386', 'i486', 'i586', 'i686', 'win32', '32-bit'],
  armv7: ['armv7', 'armv7l', 'armv7a', 'armeabi-v7a', 'armhf', 'arm32v7'],
  riscv64: ['riscv64', 'riscv-64'],
  universal: ['universal', 'universal2', 'noarch', 'any', 'all'],
  generic: [''],
}
const suffixes = [...new Set(Object.values(formats).flat())].sort((a, b) => b.length - a.length)
export function inspectName(n: string) {
  const format = suffixes.find((fmt) => n.endsWith('.' + fmt))
  if (!format) return { reason: 'format' }
  const stem = n.slice(0, -format.length - 1)
  const parts = stem
    .replace(/x86[-_]64/g, 'x64')
    .replace(/(?:^|[^a-z0-9])(linux|windows|win)[-_]?(32|64)(?=$|[^a-z0-9])/g, (_, os, bits) =>
      os === 'win' && bits === '32' ? '-win32' : '-' + os + '-x' + (bits === '32' ? '86' : '64'),
    )
    .replace(/arm[-_]64/g, 'arm64')
    .replace(/apple[-_.]silicon/g, 'applesilicon')
    .replace(/armeabi[-_]v7a/g, 'android-armv7')
    .replace(/riscv-64/g, 'riscv64')
    .replace(/(32|64)[-_]bit/g, '$1bit')
    .replace(
      /(?:^|[^a-z0-9])(windows|win|macos|linux|android|darwin|osx)(x64|x86|amd64|arm64|aarch64|armv7)(?=$|[^a-z0-9])/g,
      '-$1-$2',
    )
    .split(/[^a-z0-9]+/)
  const has = (re: RegExp) => parts.some((t) => re.test(t))
  if (
    has(
      /^(source|src|sources|debug|symbols?|pdbs?|policy|grouppolicy\w*|checksum\w*|sha\d+|signature|update|updater|delta|sdk|uninstall\w*|unins\d+|patch|headers|sbom|tools|drivers?|resources|locales?|langpacks?|updates?|dsyms?)$/,
    )
  )
    return { reason: 'aux' }
  if (has(/^(freebsd|openbsd|netbsd|dragonfly|solaris|illumos|watchos|tvos|aix|haiku|wasm\w*)$/))
    return { reason: 'os' }
  const os = new Set<Platform>()
  if (has(/^(win|win32|win64|windows|winnt|mingw32|mingw64|msvc)$/)) os.add('windows')
  if (has(/^(darwin|osx|macosx?|mac|applesilicon)$/)) os.add('macos')
  if (has(/^(android|armeabi|v8a|arm64v8a?|arm32v7)$/)) os.add('android')
  if (has(/^(ios|iphoneos|ipados)$/)) os.add('ios')
  if (
    has(/^(linux|ubuntu\d*|debian\d*|musl|alpine|fedora|centos|suse|appimage)$/) &&
    !(os.has('android') && has(/^linux$/))
  )
    os.add('linux')
  const candidates = systems.filter((p) => (formats[p] as readonly string[]).includes(format))
  if (candidates.length === 1) os.add(candidates[0])
  if (os.size > 1) return { reason: 'conflict' }
  const platform = [...os][0] as Platform | undefined
  if (platform && !candidates.includes(platform)) return { reason: 'os' }
  if (has(/^(arm32|armv[4568]\w*|armel|ppc\w*|s390\w*|mips\w*|loong\w*|sparc\w*|riscv32|ia64|arm)$/))
    return { reason: 'arch' }
  const cpus: Arch[] = []
  if (has(/^(x64|x8664|amd64|win64|64bit|intel64|intel)$/)) cpus.push('x64')
  if (has(/^(arm64|arm64e|aarch64|arm64v8a?|applesilicon)$/)) cpus.push('arm64')
  if (has(/^(x86|ia32|i[3-6]86|32bit)$/)) cpus.push('x86')
  if (has(/^(armv7[al]?|armhf|arm32v7)$/)) cpus.push('armv7')
  if (has(/^riscv64$/)) cpus.push('riscv64')
  if (has(/^(universal2?|noarch)$/) || /[-_.](all|any)$/.test(stem)) cpus.push('universal')
  if (!cpus.length && has(/^win32$/)) cpus.push('x86')
  if (cpus.length > 1) return { reason: 'conflict' }
  const arch = cpus[0] || 'generic'
  if (!candidates.some((p) => (!platform || p === platform) && supports(p, arch, format)))
    return { reason: 'arch' }
  return { platform, arch, format, archive: (archives as readonly string[]).includes(format) }
}
