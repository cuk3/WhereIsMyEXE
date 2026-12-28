import { paths } from './icons.js'
import { archName, targetName, formatName, platformName, slot, iconName, isCLI } from './targets.ts'
export { archName }
export function size(f) {
  if (!f.size) return ''
  if (f.size < 1000) return f.size + ' B'
  if (f.size < 1e5) return Math.round(f.size / 1e3) + ' KB'
  return f.size >= 1e9 ? (f.size / 1e9).toFixed(2) + ' GB' : (f.size / 1e6).toFixed(1) + ' MB'
}
export function scope(f, language) {
  return f.scope === 'file'
    ? ''
    : language === 'ru'
      ? f.scope === 'user'
        ? 'Для текущего пользователя'
        : 'Для всех пользователей'
      : f.scope === 'user'
        ? 'Per user'
        : 'All users'
}
// Standalone SVGs. No external fonts, scripts or third-party badge URLs.
export const themes = {
  native: { name: 'Native', note: 'В стиле GitHub' },
  fluent: { name: 'Fluent', note: 'В стиле Windows 11' },
  minimal: { name: 'Minimal', note: 'Тонкая рамка' },
  retro: { name: 'Retro', note: 'Классический Windows' },
  terminal: { name: 'Terminal', note: 'Командная строка' },
  custom: { name: 'Custom', note: 'Свои параметры' },
}
export const xml = (str) =>
  String(str).replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[ch],
  )
export const svgURI = (str) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(str)
const sans = '-apple-system, BlinkMacSystemFont, Segoe UI, Arial, sans-serif'
const mono = 'Consolas, Menlo, Liberation Mono, Courier New, monospace'
function luminance(c) {
  return c
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16) / 255)
    .reduce(
      (a, v, i) =>
        a + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
      0,
    )
}
const contrast = (a, b) =>
  (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05)
const onColor = (hex) => (luminance(hex) > 0.179 ? '#000000' : '#ffffff')
function tintToContrast(color, background, target = 4.5) {
  const n = onColor(background) === '#000000' ? 0 : 255
  for (let i = 0; i < 20; i++) {
    const adjusted =
      '#' +
      color
        .slice(1)
        .match(/../g)
        .map((pair) =>
          Math.round((parseInt(pair, 16) * (20 - i)) / 20 + (n * i) / 20)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
    if (contrast(adjusted, background) >= target) return adjusted
  }
  return onColor(background)
}
export function make(f, style, mode, state, count) {
  const cli = isCLI(f)
  const key = slot(f)
  // Use the two-line Windows layout for legacy CLI buttons without changing their paths.
  if (cli && !f.platform) f = { ...f, platform: 'windows' }
  const s = state,
    dark = mode === 'dark',
    ru = s.lang === 'ru',
    arch = archName(f)
  const title = targetName(f),
    down = ru ? 'Скачать' : 'Download',
    bytes = size(f),
    showSize = s.size && !!f.size
  const txtSize = showSize ? ' · ' + bytes : '',
    fileType = f.platform
      ? formatName(f)
      : f.name.toLowerCase().endsWith('.msi')
        ? 'MSI'
        : f.name.toLowerCase().endsWith('.zip')
          ? 'ZIP'
          : 'EXE'
  const alt =
    down + ' ' + title + ' (' + fileType + ')' + txtSize + (scope(f, s.lang) ? ' — ' + scope(f, s.lang) : '')
  const withIcon = s.icon,
    regular = dark ? '#f0f6fc' : '#1f2328',
    muted = dark ? '#a1abb7' : '#535d69',
    paper = dark ? '#0d1117' : '#ffffff'
  let w,
    h,
    p = [],
    defs = []
  const box = (x, y, bw, bh, r, fill, stroke = 'none', sw = 1) =>
    p.push(
      '<rect x="' +
        x +
        '" y="' +
        y +
        '" width="' +
        bw +
        '" height="' +
        bh +
        '" rx="' +
        r +
        '" fill="' +
        fill +
        '" stroke="' +
        stroke +
        '" stroke-width="' +
        sw +
        '"/>',
    )
  const line = (d, fill, stroke = 'none', sw = 1, extra = '') =>
    p.push(
      '<path d="' +
        d +
        '" fill="' +
        fill +
        '" stroke="' +
        stroke +
        '" stroke-width="' +
        sw +
        '" ' +
        extra +
        '/>',
    )
  function textAt(x, y, str, font, weight, color, anchor = 'start', face = sans, limit = 0) {
    // Constrain the longest platform labels on compact custom shapes.
    const expected = str.length * font * (face === mono ? 0.61 : 0.56)
    const fit = limit && expected > limit ? ' textLength="' + limit + '" lengthAdjust="spacingAndGlyphs"' : ''
    p.push(
      '<text x="' +
        x +
        '" y="' +
        y +
        '" font-family="' +
        face +
        '" font-size="' +
        font +
        '" font-weight="' +
        weight +
        '" text-anchor="' +
        anchor +
        '" fill="' +
        color +
        '"' +
        fit +
        '>' +
        xml(str) +
        '</text>',
    )
  }
  function glyph(k, x, y, px, c) {
    if (k === 'win' && f.platform) k = iconName(f.platform)
    if (k === 'none') return
    if (k === 'upload') {
      if (s.image)
        p.push(
          '<image x="' +
            x +
            '" y="' +
            y +
            '" width="' +
            px +
            '" height="' +
            px +
            '" preserveAspectRatio="xMidYMid meet" xlink:href="' +
            s.image +
            '"/>',
        )
      return
    }
    const filled = k === 'win' || k === 'git'
    line(
      paths[k],
      filled ? c : 'none',
      filled ? 'none' : c,
      filled ? 0 : 2,
      'transform="translate(' +
        x +
        ' ' +
        y +
        ') scale(' +
        px / 24 +
        ')" stroke-linecap="round" stroke-linejoin="round"',
    )
  }
  function grad(id, c1, c2, across = 0) {
    defs.push(
      '<linearGradient id="' +
        id +
        '" x1="0" y1="0" x2="' +
        across +
        '" y2="1"><stop stop-color="' +
        c1 +
        '"/><stop offset="1" stop-color="' +
        c2 +
        '"/></linearGradient>',
    )
    return 'url(#' + id + ')'
  }
  if (style === 'native') {
    const primary = count === 1 ? s.prefer !== 'none' : key === s.prefer
    const bg = primary ? (dark ? '#238636' : '#1f883d') : dark ? '#212830' : '#f6f8fa'
    const outline = primary ? (dark ? '#34a24b' : '#1a7536') : dark ? '#3d444d' : '#d1d9e0'
    const fg = primary ? '#ffffff' : regular
    if (f.platform) {
      w = 264
      h = 56
      box(0.5, 1.5, w - 1, h - 2, 8, dark ? '#010409' : '#e6e8eb')
      box(0.5, 0.5, w - 1, h - 2, 8, bg, outline)
      if (withIcon) glyph('win', 15, 16, 23, fg)
      const x = withIcon ? 50 : 16
      textAt(x, 23, title, 15, 600, fg, 'start', sans, w - x - 44)
      textAt(
        x,
        41,
        down + ' ' + fileType + txtSize,
        12,
        400,
        primary ? '#ffffff' : muted,
        'start',
        sans,
        w - x - 44,
      )
      glyph('dl', w - 34, 18, 18, fg)
    } else {
      const start = withIcon ? 39 : 16
      const label = down + (withIcon ? ' ' : ' Windows ') + arch
      const central = (ru ? 58 : 71) + 51 + (withIcon ? 0 : 64)
      const counter = showSize ? Math.max(73, bytes.length * 7 + 17) : 0
      w = start + central + (showSize ? counter + 9 : 0) + 14
      h = 39
      box(0.5, 1.5, w - 1, h - 2, 7, dark ? '#010409' : '#e6e8eb')
      box(0.5, 0.5, w - 1, h - 2, 7, bg, outline)
      if (withIcon) glyph('win', 14, 11, 16, fg)
      textAt(start + central / 2, 24, label, 14, 600, fg, 'middle')
      if (showSize) {
        const x = w - 13 - counter
        box(
          x,
          8.5,
          counter,
          21,
          10.5,
          primary ? (dark ? '#1a6631' : '#176a30') : dark ? '#343c46' : '#e6e9ed',
        )
        textAt(x + counter / 2, 23.5, bytes, 12, 500, fg, 'middle')
      }
    }
  } else if (style === 'fluent') {
    w = f.platform ? 280 : withIcon ? 267 : 225
    h = 66
    const blue = dark ? '#77ceff' : '#0067be'
    box(1, 2, w - 2, h - 2.5, 10, dark ? '#05090e' : '#d5e0ed')
    box(
      0.6,
      0.6,
      w - 1.2,
      h - 3,
      10,
      grad('surface', dark ? '#283443' : '#f4faff', dark ? '#1a2431' : '#e2f0ff', 1),
      dark ? '#3a526a' : '#c3d8ef',
      1.2,
    )
    if (withIcon && f.platform && f.platform !== 'windows') glyph('win', 16, 17, 31, blue)
    else if (withIcon) {
      const tile = [
        ['#4cd5ff', '#1488ed'],
        ['#54bdff', '#0274e5'],
        ['#1da5f2', '#006be2'],
        ['#1886ed', '#084dc4'],
      ]
      tile.forEach(([a, b], n) =>
        box(16 + (n % 2) * 16, 17 + Math.floor(n / 2) * 16, 14.4, 14.4, 1.2, grad('pane' + n, a, b, 1)),
      )
    }
    textAt(
      withIcon ? 60 : 17,
      28,
      title,
      16,
      600,
      dark ? '#f0f6ff' : '#11253a',
      'start',
      sans,
      f.platform ? 166 : 0,
    )
    textAt(
      withIcon ? 60 : 17,
      47,
      down + ' ' + fileType + txtSize,
      12,
      400,
      dark ? '#c3d5e4' : '#3e5a75',
      'start',
      sans,
      f.platform ? 166 : 0,
    )
    box(w - 47, 16, 33, 33, 7, blue)
    glyph('dl', w - 40, 22.5, 19, dark ? '#061d31' : 'white')
  } else if (style === 'minimal') {
    w = f.platform ? 280 : (withIcon ? 193 : 170) + (showSize ? 84 : 0)
    h = 44
    box(0.5, 0.5, w - 1, h - 1, 22, paper, dark ? '#56616e' : '#bac3cf')
    if (withIcon) glyph('win', 18, 14.5, 15, regular)
    if (f.platform) {
      const x = withIcon ? 43 : 20
      textAt(
        x,
        27,
        title,
        13,
        600,
        regular,
        'start',
        sans,
        Math.min(129, w - x - 52 - Math.min(108, (fileType.length + txtSize.length) * 6.5)),
      )
      textAt(w - 42, 27, fileType + txtSize, 11.5, 400, muted, 'end', sans, 108)
    } else textAt(withIcon ? 43 : 20, 27, title, 14, 500, regular)
    if (!f.platform && showSize) textAt(w - 47, 27, bytes, 13, 400, muted, 'end')
    line(
      'M' + (w - 25) + ' 14v15m-6-6 6 6 6-6',
      'none',
      regular,
      1.65,
      'stroke-linecap="round" stroke-linejoin="round"',
    )
  } else if (style === 'retro') {
    w = f.platform ? 280 : withIcon ? 264 : 224
    h = 60
    const face = 'Tahoma, Verdana, Arial, sans-serif'
    p.push('<g shape-rendering="crispEdges">')
    box(0, 0, w, h, 0, '#000000')
    box(0, 0, w - 2, h - 2, 0, '#ffffff')
    box(2, 2, w - 4, h - 4, 0, '#808080')
    box(2, 2, w - 6, h - 6, 0, '#c0c0c0')
    box(4, 4, w - 8, h - 8, 0, '#c0c0c0')
    p.push(
      '<rect x="7" y="7" width="' +
        (w - 16) +
        '" height="' +
        (h - 16) +
        '" fill="none" stroke="#363636" stroke-dasharray="1 2"/>',
    )
    if (withIcon && f.platform && f.platform !== 'windows') glyph('win', 17, 15, 29, '#000080')
    else if (withIcon) {
      // A tiny pixel-art disk with a four-pane label.
      p.push('<g transform="translate(16 14) scale(2)">')
      line('M0 0h14v1h1v1h1v14H0Z', '#101018')
      line('M1 1h12v1h1v1h1v12H1Z', '#000080')
      box(3, 1, 9, 5, 0, '#bdbdc7')
      box(8, 1, 2, 4, 0, '#15152b')
      box(3, 8, 10, 7, 0, '#fff')
      box(4, 9, 2, 2, 0, '#df2929')
      box(6, 9, 2, 2, 0, '#008035')
      box(4, 11, 2, 2, 0, '#193ede')
      box(6, 11, 2, 2, 0, '#ffc500')
      box(9, 10, 3, 1, 0, '#969699')
      box(9, 12, 3, 1, 0, '#969699')
      p.push('</g>')
    }
    const arrowX = w - 37
    line('M' + arrowX + ' 21h7v9h5l-8.5 9-8.5-9h5Z', '#000080')
    p.push('</g>')
    textAt(withIcon ? 60 : 19, 27, title, 15, 700, '#050505', 'start', face, cli ? 164 : 0)
    textAt(
      withIcon ? 60 : 19,
      44,
      down + ' ' + fileType + txtSize,
      12,
      400,
      '#171717',
      'start',
      face,
      f.platform ? 172 : 0,
    )
  } else if (style === 'terminal') {
    w = withIcon ? 275 : 250
    h = 59
    const fg = dark ? '#70efa9' : '#62ed9c',
      stroke = dark ? '#35574c' : '#192e29'
    box(0.5, 0.5, w - 1, h - 1, 6, '#0d1b19', stroke)
    textAt(14, 24, '>', 16, 700, fg, 'start', mono)
    if (f.platform) {
      const command =
        (ru ? 'скачать' : 'download') +
        ' ' +
        [f.platform, f.arch === 'generic' ? '' : f.arch, cli ? 'CLI' : ''].filter(Boolean).join('-')
      textAt(32, 24, command, 13, 600, '#ecfff7', 'start', mono, w - 91)
      box(36 + Math.min(w - 91, command.length * 7.93), 12, 7, 14, 0, fg)
    } else {
      textAt(
        32,
        24,
        (ru ? 'скачать' : 'download') + ' win-' + arch.toLowerCase(),
        14,
        600,
        '#ecfff7',
        'start',
        mono,
      )
      box(34 + ((ru ? 7 : 8) + 5 + arch.length) * 8.45, 12, 7, 14, 0, fg)
    }
    textAt(
      15,
      44,
      '# ' + fileType.toLowerCase() + (showSize ? ' / ' + bytes : ''),
      12,
      400,
      '#95c9b9',
      'start',
      mono,
    )
    if (withIcon) glyph('win', w - 38, 19, 21, fg)
  } else {
    const { color: c, shape, width, height, radius, logo } = s
    const badge = shape === 'badge',
      outline = shape === 'line',
      on = onColor(c)
    w = width
    h = height
    const r = Math.min(radius, h / 2),
      px = badge ? 16 : Math.min(26, h * 0.39)
    const inset = badge
      ? Math.min(19, Math.max(11, Math.round(r * 0.4) + 6))
      : Math.max(15, Math.round(r * 0.45) + 8)
    const fill = outline ? paper : c
    const fg = outline ? tintToContrast(c, paper) : on
    const stroke = tintToContrast(c, paper, 2.1)
    const border = outline ? 2 : 1
    const ix = withIcon ? inset + px + 10 : inset
    if (badge) {
      const cut = Math.round(w * (f.platform ? (withIcon ? 0.39 : 0.3) : withIcon ? 0.44 : 0.39)),
        base = dark ? '#323b49' : '#263143'
      defs.push(
        '<clipPath id="frame"><rect x="0" y="0" width="' +
          w +
          '" height="' +
          h +
          '" rx="' +
          r +
          '"/></clipPath>',
      )
      box(0.5, 0.5, w - 1, h - 1, r, c, stroke)
      p.push('<path d="M0 0H' + cut + 'V' + h + 'H0Z" fill="' + base + '" clip-path="url(#frame)"/>')
      if (withIcon) glyph(logo, inset, h / 2 - px / 2, px, 'white')
      textAt(
        (cut + (withIcon ? inset + px + 4 : 0)) / 2,
        h / 2 + 4.5,
        f.platform ? platformName(f) : down,
        12.5,
        600,
        'white',
        'middle',
      )
      textAt(
        (w + cut) / 2,
        h / 2 + 4.5,
        (f.platform
          ? [
              f.arch === 'generic' ? '' : f.platform === 'macos' && f.arch === 'arm64' ? 'ARM64' : arch,
              cli ? 'CLI' : '',
              fileType,
            ]
              .filter(Boolean)
              .join(' ')
          : arch) + txtSize,
        12.5,
        600,
        on,
        'middle',
        sans,
        f.platform ? w - cut - 12 : 0,
      )
    } else {
      box(border / 2, border / 2, w - border, h - border, r, fill, stroke, border)
      if (withIcon) glyph(logo, inset, h / 2 - px / 2, px, fg)
      const minSpace = w - ix - inset,
        arrow = minSpace >= 189
      textAt(
        ix,
        h / 2 - 4,
        title,
        Math.min(17, Math.round(h * 0.29)),
        650,
        fg,
        'start',
        sans,
        f.platform ? minSpace - (arrow ? 24 : 0) : 0,
      )
      textAt(
        ix,
        h / 2 + 14,
        down + ' ' + fileType + txtSize,
        minSpace < 160 ? 11.5 : 12.5,
        450,
        fg,
        'start',
        sans,
        f.platform ? minSpace - (arrow ? 24 : 0) : 0,
      )
      if (arrow && (!withIcon || logo !== 'dl')) glyph('dl', w - inset - 19, h / 2 - 9.5, 19, fg)
    }
  }
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' +
    w +
    '" height="' +
    h +
    '" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '"><title>' +
    xml(alt) +
    '</title>' +
    (defs.length ? '<defs>' + defs.join('') + '</defs>' : '') +
    p.join('') +
    '</svg>'
  return { svg, alt, w, h }
}
