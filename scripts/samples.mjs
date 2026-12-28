// Run after npm run e2e to regenerate both README comparisons.
import fs from 'node:fs'
import lib from '../.build/library.cjs'

const styles = ['Native', 'Fluent', 'Minimal', 'Retro', 'Terminal', 'Custom']
const file = (style, path) => fs.readFileSync('.build/' + style.toLowerCase() + '/' + path, 'utf8')
const release = JSON.parse(fs.readFileSync('src/web/localsend.json', 'utf8'))
fs.mkdirSync('examples', { recursive: true })
fs.writeFileSync('examples/whereismyexe.json', file('multi-default', lib.CFG))

for (const language of ['en', 'ru']) {
  const title = language === 'ru' ? 'Шесть стилей кнопок скачивания' : 'Six download button styles'
  const rows = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="840" height="336" viewBox="0 0 840 336">',
    `<title>${title}</title>`,
    '<rect width="840" height="336" rx="14" fill="#f3f5fa"/>',
  ]
  for (const [i, style] of styles.entries()) {
    const choices = [
      'windows-x64-exe',
      'macos-generic-dmg',
      'linux-x64-appimage',
      'windows-arm64-zip',
      'android-arm64-apk',
      'linux-arm64-deb',
    ]
    const kit = JSON.parse(file(style, lib.CFG))
    const config = lib.config(
      { ...kit, ...JSON.parse(file('multi-default', lib.CFG)), style: kit.style, language },
      'localsend/localsend',
    )
    const files = lib.resolve(config.repository, config.buttons, release)
    const { previews } = lib.block(lib.view(config), files, release.tag_name, release.html_url)
    const { svg, w, h } = previews.find(({ f }) => lib.slot(f) === choices[i]).light
    if (language === 'en') fs.writeFileSync('examples/' + config.style + '.svg', svg)
    const x = 16 + (i % 2) * 406
    const y = 14 + Math.floor(i / 2) * 106
    rows.push(
      `<rect x="${x}" y="${y}" width="396" height="96" rx="10" fill="white"/>`,
      `<text x="${x + 17}" y="${y + 52}" font-family="Segoe UI,Arial,sans-serif" font-size="15" font-weight="600" fill="#212633">${style}</text>`,
      svg.replace('<svg ', `<svg x="${x + 242 - w / 2}" y="${y + 48 - h / 2}" `),
    )
  }
  const name = language === 'ru' ? 'styles.ru.svg' : 'styles.svg'
  fs.writeFileSync('examples/' + name, [...rows, '</svg>', ''].join('\n'))
}
