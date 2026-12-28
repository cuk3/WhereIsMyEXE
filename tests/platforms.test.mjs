import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import lib from '../.build/library.cjs'
import { repo, release, settings, demo } from './shared.mjs'
const results = (...names) => lib.analyze(repo, release('1.2.3', names))
const matrix = {
  'app-linux64.zip': 'linux-x64-zip',
  'app-arduino-win-32.zip': 'windows-x86-zip',
  'app-windows-64.exe': 'windows-x64-exe',
  'app-win32-x64.exe': 'windows-x64-exe',
  'app-win32-arm64.zip': 'windows-arm64-zip',
  'app-windows-i686.msi': 'windows-x86-msi',
  'app_winarm64.msix': 'windows-arm64-msix',
  'app-darwin-universal2.dmg': 'macos-universal-dmg',
  'app-macos-apple-silicon.pkg': 'macos-arm64-pkg',
  'app-Intel.dmg': 'macos-x64-dmg',
  'app-aarch64-apple-darwin.tar.gz': 'macos-arm64-tar-gz',
  'app-arm64-macos.zip': 'macos-arm64-zip',
  'app-x86_64-unknown-linux-gnu.tar.xz': 'linux-x64-tar-xz',
  'app-linux-x86-64.AppImage': 'linux-x64-appimage',
  'app_aarch64.deb': 'linux-arm64-deb',
  'app-armhf.rpm': 'linux-armv7-rpm',
  'app-riscv64.flatpak': 'linux-riscv64-flatpak',
  'app-x86_64.pkg.tar.zst': 'linux-x64-pkg-tar-zst',
  'app.flatpakref': 'linux-generic-flatpakref',
  'app-linux-amd64.zip': 'linux-x64-zip',
  'app-android-arm64-v8a.apk': 'android-arm64-apk',
  'app-armeabi-v7a.apk': 'android-armv7-apk',
  'app-x86_64.apk': 'android-x64-apk',
  'app-universal.apk': 'android-universal-apk',
  'app-ios-arm64.ipa': 'ios-arm64-ipa',
  'app.ipa': 'ios-generic-ipa',
  'app.dmg': 'macos-generic-dmg',
  'app.apk': 'android-generic-apk',
}
test('Detect release format, OS and CPU without assuming a CPU for unlabelled packages', () => {
  const rows = results(...Object.keys(matrix))
  for (const row of rows) assert.equal(row.file && lib.slot(row.file), matrix[row.name], row.name)
  const fixture = JSON.parse(fs.readFileSync('src/web/localsend.json'))
  const saved = lib.analyze('localsend/localsend', fixture)
  assert.equal(saved.filter((r) => r.file).length, fixture.assets.length - 1)
  assert.equal(saved.find((r) => r.name.endsWith('arm64v8.apk')).file.arch, 'arm64')
  assert.equal(saved.find((r) => r.name.endsWith('arm32v7.apk')).file.arch, 'armv7')
  assert.equal(saved.find((r) => r.name.endsWith('arm-64.deb')).file.arch, 'arm64')
})
test('Unsupported targets, conflicting file hints and build metadata are not offered', () => {
  for (const r of results(
    'app-win-x64.apk',
    'app-linux-arm64.dmg',
    'app-x64-arm64.zip',
    'app-freebsd-x64.zip',
    'app-linux-armv6.tar.gz',
    'app-arm64.ipa.asc',
    'app-x86.apk.sha256',
    'app-ios-sources.zip',
    'app-mac-debug.zip',
    'app-linux-ppc64le.rpm',
    'app-x64.ipa',
    'app-linux-x64.exe',
    'app-ios-arm64-macos.zip',
    'app-symbols.dmg',
  )) {
    assert(!r.file, r.name)
  }
  const [ambiguous, unknown] = results('app-amd64.zip', 'app.tar.gz')
  assert(ambiguous.manual && !ambiguous.file.platform)
  assert.equal(unknown.file.arch, 'generic')
  assert(!unknown.file.platform)
})
test('The Action validates the complete target. Manual labels can only resolve missing information', () => {
  const r = release('1.2.3', ['sample-1.2.3-linux-x64.zip', 'sample-1.2.3-arm64.zip', 'sample-1.2.3.dmg'])
  const [linux, unknown, mac] = lib.analyze(repo, r).map((row) => lib.ruleFor(row.file))
  const resolve = (...rules) => lib.resolve(repo, rules, r)
  const manual = { ...unknown, platform: 'windows' }
  assert.equal(resolve(manual)[0].platform, 'windows')
  assert.equal(resolve({ ...mac, arch: 'arm64' })[0].arch, 'arm64')
  for (const wrong of [
    { ...linux, platform: 'windows' },
    { ...linux, arch: 'arm64' },
    { ...manual, arch: 'x64' },
  ])
    assert.throws(() => resolve(wrong), { code: 'AMBIGUOUS' })
  assert.throws(() => resolve(manual, { ...manual, platform: 'macos' }), { code: 'AMBIGUOUS' })
  const cfg = { ...settings(), schemaVersion: 2, buttons: [linux, manual, mac], primary: lib.slot(linux) }
  assert(lib.config(cfg, repo))
  for (const d of [
    { buttons: [linux, linux] },
    { buttons: [linux, { ...manual, platform: '../../path' }] },
    { primary: 'x64' },
    { buttons: [linux, { ...mac, platform: 'linux' }] },
    { buttons: [linux, { ...mac, arch: 'x86' }] },
    { buttons: [linux, { ...mac, arch: '../foo' }] },
    { buttons: [linux, unknown] },
    { buttons: Array(33).fill(linux) },
  ])
    assert.throws(() => lib.config({ ...cfg, ...d }, repo), { code: 'BAD_CONFIG' })
  assert(!lib.managedPath('whereismyexe/../../other.svg'))
  assert(!lib.managedPath('whereismyexe/linux-x64-exe.svg'))
  assert(!lib.managedPath('whereismyexe/random.svg'))
  assert(lib.managedPath('whereismyexe/macos-arm64-tar-gz-dark.svg'))
  const legacy = settings()
  const old = lib.resolve(repo, legacy.buttons, demo)
  const oldBlock = lib.block(lib.view(legacy), old, demo.tag_name, demo.html_url)
  assert.deepEqual(
    Object.keys(oldBlock.bundle).sort(),
    ['arm64', 'x64'].flatMap((a) => ['-dark', ''].map((s) => 'whereismyexe/windows-' + a + s + '.svg')),
  )
})
test('All themes render distinguishable platform, architecture and format labels and usable links', () => {
  const files = results(...Object.keys(matrix)).map((r) => r.file)
  for (const style of lib.styles)
    for (const language of ['ru', 'en']) {
      const s = {
        ...settings(),
        style,
        language,
        primary: 'linux-x64-zip',
        custom:
          style === 'custom'
            ? { width: 240, height: 30, radius: 14, shape: 'badge', color: '#abcdef', logo: 'win' }
            : undefined,
      }
      const result = lib.block(lib.view(s), files, 'v1', 'https://github.com/' + repo + '/releases/tag/v1')
      assert.equal((result.markdown.match(/<img /g) || []).length, files.length)
      for (const path in result.bundle) assert(lib.managedPath(path))
      for (const { f, light, dark } of result.previews) {
        for (const preview of [light, dark]) {
          assert(preview.alt.includes(lib.targetName(f)))
          assert(preview.alt.includes(lib.formatName(f)))
          assert(!/undefined|NaN|<script/.test(preview.svg))
          assert(!f.platform || f.platform === 'windows' || !preview.svg.includes('Windows'))
        }
        assert(result.markdown.includes(f.url))
      }
    }
})
test('Schema matches supported combinations and retains the original Windows rules', () => {
  const schema = JSON.parse(fs.readFileSync('schema/config.schema.json'))
  const [v1, v2] = schema.oneOf.map((branch) => branch.properties)
  assert.equal(v1.schemaVersion.const, 1)
  assert.equal(v2.schemaVersion.const, 2)
  const rules = v2.buttons.items.oneOf.map((x) => x.properties)
  assert.deepEqual(
    rules.map((r) => r.platform.const),
    lib.systems,
  )
  for (const r of rules) {
    const p = r.platform.const
    assert.deepEqual(r.format.enum, lib.formats[p])
    assert.deepEqual(r.arch.enum, lib.architectures[p])
  }
})

test('CLI is a filename token, not a substring or a schema change', () => {
  for (const name of ['cli.exe', 'App_CLI-x64.exe', 'app.cLi.msi', 'App-cli-linux-x64.tar.gz'])
    assert(lib.isCLI({ name }), name)
  for (const name of ['Clicky-x64.exe', 'client.dmg', 'Eclipse.msi', 'app-acli.zip'])
    assert(!lib.isCLI({ name }), name)
  const fixture = JSON.parse(fs.readFileSync('src/web/localsend.json'))
  const files = lib.analyze('localsend/localsend', fixture).flatMap((r) => (r.file ? [r.file] : []))
  assert.equal(files.length, 22)
  assert.equal(files.filter(lib.isCLI).length, 8)
})

test('All styles keep CLI visible, with adjacent link tags and matching light and dark SVGs', () => {
  const r = release('1.2.3', ['app-CLI-1.2.3-windows-x64.exe', 'app_Cli-1.2.3-macos-arm64.tar.gz'])
  const rules = lib.analyze(repo, r).map((row) => lib.ruleFor(row.file))
  const { platform, ...legacy } = rules[0]
  for (const schemaVersion of [1, 2])
    for (const style of lib.styles)
      for (const language of ['ru', 'en'])
        for (const shape of style === 'custom' ? ['card', 'badge', 'line'] : [null]) {
          const c = { ...settings(), schemaVersion, language, style, primary: 'none',
            buttons: schemaVersion === 1 ? [legacy] : rules }
          if (shape) c.custom = {
            width: 240, height: shape === 'badge' ? 30 : 48, radius: 12, shape, color: '#6742de', logo: 'win',
          }
          const cfg = lib.config(c, repo)
          const files = lib.resolve(repo, cfg.buttons, r)
          const { markdown, previews, bundle } = lib.block(lib.view(cfg), files, r.tag_name, r.html_url)
          const anchors = [...markdown.matchAll(/<a href="([^"]+\/download\/[^"]+)">([\s\S]*?)<\/a>/g)]
          assert.equal(anchors.length, files.length)
          assert(!markdown.includes('github.com/cuk3'))
          for (const [i, { f, light, dark }] of previews.entries()) {
            const [, href, html] = anchors[i]
            assert.equal(href, f.url)
            assert.equal(html.replace(/<[^>]+>/g, ''), '')
            assert(html.includes('alt="' + light.alt + '"'))
            for (const item of [light, dark]) {
              assert(item.alt.includes('CLI'))
              assert.match(item.svg, /<text [^>]+>[^<]*CLI[^<]*<\/text>/, style)
            }
            const src = html.match(/<img src="\.\/([^"]+)"/)[1]
            assert.equal(bundle[src], light.svg)
            const srcset = html.match(/<source media="\(prefers-color-scheme: dark\)" srcset="\.\/([^"]+)"/)
            if (light.svg === dark.svg) assert.equal(srcset, null)
            else assert.equal(bundle[srcset[1]], dark.svg)
          }
        }
})
