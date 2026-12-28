import { make, xml, scope } from './themes.js'
import { slot, fail, type Picked } from './release.ts'
import type { Settings } from './config.ts'
export const START = '<!-- WhereIsMyEXE: start -->',
  END = '<!-- WhereIsMyEXE: end -->'
export type Content = Record<string, string>
export function view(c: Settings, image = '') {
  return {
    style: c.style,
    lang: c.language,
    prefer: c.primary,
    icon: c.showIcon,
    size: c.showSize,
    version: c.showVersion,
    ...c.custom,
    image,
  }
}
export function block(s: any, files: Picked[], tag: string, rel: string) {
  const notes = [
    s.version ? xml(tag) : '',
    files.every((f) => f.scope === files[0].scope) ? scope(files[0], s.lang) : '',
    '<a href="' + xml(rel) + '">' + (s.lang === 'ru' ? 'Все файлы' : 'All downloads') + '</a>',
  ]
    .filter(Boolean)
    .join(' · ')
  const rows: string[] = [],
    bundle: Content = {}
  const previews = files.map((f) => {
    const light = make(f, s.style, 'light', s, files.length),
      dark = make(f, s.style, 'dark', s, files.length)
    const base = 'whereismyexe/' + (f.platform ? slot(f) : 'windows-' + f.arch)
    const name = base + '.svg',
      alt = base + '-dark.svg'
    bundle[name] = light.svg
    const img = '<img src="./' + name + '" alt="' + xml(light.alt) + '" width="' + light.w + '">'
    let picture = img
    if (dark.svg !== light.svg) {
      bundle[alt] = dark.svg
      const source = '<source media="(prefers-color-scheme: dark)" srcset="./' + alt + '">'
      picture = '<picture>' + source + img + '</picture>'
    }
    // GitHub underlines whitespace text nodes inside links. Keep spacing outside the anchor.
    rows.push('  <a href="' + xml(f.url) + '">' + picture + '</a>')
    return { f, light, dark }
  })
  const markdown = [
    START,
    '<p align="center">',
    rows.join('\n  &nbsp;\n'),
    '</p>',
    '<p align="center">',
    '  ' + notes,
    '</p>',
    END,
    '',
  ].join('\n')
  return { notes, markdown, bundle, previews }
}
export function replaceBlock(readme: string, md: string) {
  const src = readme.replace(/^\uFEFF/, '')
  let open = '',
    start = -1,
    end = -1,
    pos = 0,
    crlf = false
  const bad = () =>
    fail('BAD_MARKERS', 'Keep exactly one pair of standalone WhereIsMyEXE comments outside code blocks.')
  for (const line of src.split(/(?<=\n)/)) {
    const row = line.replace(/\r?\n$/, '')
    if (open) {
      if (new RegExp('^ {0,3}' + open[0] + '{' + open.length + ',}\\s*$').test(row)) open = ''
    } else {
      const fence = row.match(/^ {0,3}([~]{3,}|[\x60]{3,})/)
      if (fence) open = fence[1]
      else if (row === START) {
        if (start >= 0) bad()
        start = pos
        crlf = line.endsWith('\r\n')
      } else if (row === END) {
        if (start < 0 || end >= 0) bad()
        end = pos + row.length
      } else if (!/^(    |\t)/.test(row) && (row.includes(START) || row.includes(END))) bad()
    }
    pos += line.length
  }
  if (open || start < 0 || end < 0) bad()
  return (
    readme.slice(0, readme.length - src.length + start) +
    md.trimEnd().replace(/\n/g, crlf ? '\r\n' : '\n') +
    src.slice(end)
  )
}
