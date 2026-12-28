import { icon } from '../core/icons.js'
import { make, themes, scope, archName, size, xml, svgURI } from '../core/themes.js'
import { block } from '../core/render.ts'
import { analyze, repository, resolve, ruleFor, family, matches, Failure } from '../core/release.ts'
import { checkPNG, config, CFG, PNG } from '../core/config.ts'
import { Github } from '../core/api.ts'
import { zip } from './zip.js'
import demo from './demo.json'
import { workflow, instructions, ref } from './install.js'
import { dictionary } from './strings.js'
const $ = (s) => document.getElementById(s),
  qa = (s) => [...document.querySelectorAll(s)]
qa('[data-i]').forEach((i) => (i.outerHTML = icon(i.dataset.i, i.dataset.s)))
let current = demo,
  previous = null,
  historical = false,
  isDemo = true,
  files = analyze('microsoft/PowerToys', demo)
    .filter((x) => x.file)
    .map((x) => x.file)
    .sort((a, b) => b.arch.localeCompare(a.arch)),
  tag = demo.tag_name,
  rel = demo.html_url
function defaultState() {
  return {
    mode: 'commit',
    arch: ['x64', 'arm64'],
    scope: 'user',
    prefer: 'x64',
    style: 'native',
    size: true,
    version: true,
    icon: true,
    lang: 'en',
    theme: 'light',
    view: 'preview',
    color: '#6742DE',
    logo: 'win',
    image: '',
    shape: 'card',
    width: 273,
    height: 68,
    radius: 12,
    sample: 'x64',
    remembered: { card: [273, 68, 12], line: [273, 64, 10], badge: [240, 34, 6] },
  }
}
let state = defaultState(),
  bundle = {},
  markdown = '',
  timer
function toast(message) {
  $('toast').hidden = false
  $('toast').textContent = tr(message)
  clearTimeout(timer)
  timer = setTimeout(() => ($('toast').hidden = true), 3600)
}
function show(title, body) {
  $('modalTitle').textContent = title
  $('contents').innerHTML = body
  if (!$('dialog').open) $('dialog').showModal()
  translate()
}
$('close').onclick = () => $('dialog').close()
$('dialog').onclick = (e) => {
  if (e.target !== $('dialog')) return
  const r = e.target.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close()
}
const colors = ['#0969DA', '#6742DE', '#198754', '#EA580C', '#D02963', '#24292F']
$('colors').innerHTML =
  colors
    .map(
      (c, i) =>
        '<button class="swatch" aria-label="' +
        ['Синий', 'Фиолетовый', 'Зелёный', 'Оранжевый', 'Розовый', 'Графит'][i] +
        '" style="--paint:' +
        c +
        '" data-color="' +
        c +
        '"></button>',
    )
    .join('') +
  '<label title="Свой цвет" class="swatch custom"><input type="color" aria-label="Свой цвет" id="custom"></label>'
const selected = () =>
  files.filter((f) => state.arch.includes(f.arch) && (!isDemo || f.scope === state.scope))
function active(b, val) {
  b.classList.toggle('active', val)
  b.setAttribute('aria-pressed', String(val))
}
function updateControls() {
  const s = state
  qa('[data-v]').forEach((b) => {
    const k = b.parentNode.id
    if (k === 'arch') b.disabled = !files.some((f) => f.arch === b.dataset.v)
    active(b, k === 'arch' ? s.arch.includes(b.dataset.v) : s[k] === b.dataset.v && (k !== 'logo' || s.icon))
  })
  document.querySelector('[data-toggle="size"]').hidden = !selected().some((f) => f.size)
  document.querySelector('[data-toggle="version"]').hidden = !tag
  qa('[data-toggle]').forEach((b) => active(b, s[b.dataset.toggle]))
  qa('[data-color]').forEach((b) => active(b, s.color === b.dataset.color))
  $('custom').parentElement.classList.toggle('own', !colors.includes(s.color))
  if (document.activeElement !== $('hex')) $('hex').value = s.color
  $('custom').value = s.color
  $('customPanel').hidden = s.style !== 'custom'
  $('primary').hidden = s.style !== 'native' || s.arch.length < 2
  $('height').min = s.shape === 'badge' ? 30 : 48
  $('radius').max = Math.floor(s.height / 2)
  for (const field of ['width', 'height', 'radius']) {
    $(field).value = s[field]
    $(field).nextElementSibling.textContent = s[field] + ' px'
  }
  $('iconCaption').textContent = s.style === 'custom' ? 'Показать значок' : 'Значок Windows'
  active($('upload'), s.logo === 'upload' && s.icon)
  $('upload').innerHTML = (s.image ? '<img src="' + s.image + '" alt="">' : icon('upload', 16)) + 'PNG'
  const comparing = s.view === 'compare',
    preview = s.view === 'preview'
  $('canvas').hidden = !preview
  $('code').hidden = s.view !== 'code'
  $('comparison').hidden = !comparing
  $('theme').hidden = !preview
  $('toolSep').hidden = !preview
  $('canvas').classList.toggle('night', s.theme === 'dark')

  $('compareNow').innerHTML = (comparing ? 'В README' : 'Сравнить') + icon('right', 15)
}
function scrollPreview() {
  if (window.matchMedia('(max-width:880px)').matches)
    document.querySelector('.panel').scrollIntoView({ block: 'start' })
}
function compare(links) {
  if (!links.some((f) => f.arch === state.sample)) state.sample = links[0].arch
  const file = links.find((f) => f.arch === state.sample)
  $('sample').innerHTML = links
    .map((f) => '<button data-arch="' + f.arch + '">' + archName(f) + '</button>')
    .join('')
  for (const b of qa('#sample button')) {
    active(b, b.dataset.arch === state.sample)
    b.disabled = links.length === 1
    b.onclick = () => {
      state.sample = b.dataset.arch
      compare(links)
      $('sample').querySelector('.active').focus({ preventScroll: true })
    }
  }
  $('pairs').replaceChildren()
  for (const [key, theme] of Object.entries(themes)) {
    const row = document.createElement('button'),
      chosen = key === state.style
    row.className = 'pair' + (chosen ? ' chosen' : '')
    row.dataset.design = key
    row.setAttribute('aria-label', t('Выбрать ', 'Choose ') + theme.name)
    row.setAttribute('aria-pressed', String(chosen))
    row.innerHTML =
      '<span class="choice"><b>' +
      theme.name +
      (chosen ? icon('check', 16) : '') +
      '</b><small>' +
      theme.note +
      '</small></span>'
    for (const mode of ['light', 'dark']) {
      const item = make(file, key, mode, state, links.length),
        sample = document.createElement('span'),
        img = document.createElement('img')
      sample.className = 'sample ' + mode
      img.alt =
        theme.name +
        ' · ' +
        (mode === 'light' ? t('Светлая', 'Light') : t('Тёмная', 'Dark')) +
        ' · ' +
        item.alt
      img.src = svgURI(item.svg)
      img.width = item.w
      sample.append(img)
      row.append(sample)
    }
    row.onclick = () => {
      state.style = key
      state.view = 'preview'
      render()
      scrollPreview()
      $('view').querySelector('.active').focus({ preventScroll: true })
    }
    $('pairs').append(row)
  }
}
function render() {
  const links = selected()
  updateControls()
  buildBlock(links)
  if (state.view === 'compare') compare(links)
  translate()
}
qa('[data-v]').forEach(
  (b) =>
    (b.onclick = () => {
      const k = b.parentNode.id,
        v = b.dataset.v
      if (k === 'arch') {
        if (state.arch.length === 1 && state.arch.includes(v)) return toast('Оставь хотя бы одну архитектуру')
        state.arch = state.arch.includes(v) ? state.arch.filter((a) => a !== v) : [...state.arch, v]
        if (!state.arch.includes(state.sample)) state.sample = state.arch[0]
      } else if (k === 'shape') {
        state.remembered[state.shape] = [state.width, state.height, state.radius]
        ;[state.width, state.height, state.radius] = state.remembered[v]
        state.shape = v
      } else {
        state[k] = v
        if (k === 'logo') state.icon = true
      }
      render()
    }),
)
qa('[data-toggle]').forEach(
  (b) =>
    (b.onclick = () => {
      const k = b.dataset.toggle
      state[k] = !state[k]
      render()
    }),
)
qa('[data-color]').forEach(
  (b) =>
    (b.onclick = () => {
      state.color = b.dataset.color
      render()
    }),
)
$('custom').oninput = (e) => {
  state.color = e.target.value.toUpperCase()
  render()
}
$('hex').oninput = (e) => {
  const c = e.target.value.trim().replace(/^#/, '').toUpperCase()
  if (/^[0-9A-F]{6}$/.test(c)) {
    state.color = '#' + c
    render()
  }
}
$('hex').onblur = (e) => {
  e.target.value = state.color
}
$('hex').onkeydown = (e) => {
  if (e.key === 'Enter' || e.key === 'Escape') e.target.blur()
}
for (const k of ['width', 'height', 'radius'])
  $(k).oninput = (e) => {
    state[k] = Number(e.target.value)
    state.radius = Math.min(state.radius, Math.floor(state.height / 2))
    render()
  }
$('upload').onclick = () => $('iconFile').click()
$('iconFile').onchange = async (e) => {
  const f = e.target.files[0]
  e.target.value = ''
  if (!f) return
  try {
    if (f.size > 256 * 1024) throw Error('Выбери PNG до 256 КБ')
    const head = new DataView(await f.slice(0, 24).arrayBuffer())
    if (head.byteLength !== 24 || head.getUint32(0) !== 0x89504e47 || head.getUint32(4) !== 0x0d0a1a0a)
      throw Error('Выбери значок в формате PNG')
    if (head.getUint32(16) > 1024 || head.getUint32(20) > 1024)
      throw Error('Размер значка не должен превышать 1024 × 1024')
    checkPNG(new Uint8Array(await f.arrayBuffer()))
    const reader = new FileReader()
    const src = await new Promise((ok, no) => {
      reader.onload = () => ok(reader.result)
      reader.onerror = () => no(Error())
      reader.readAsDataURL(f.slice(0, f.size, 'image/png'))
    })
    const probe = new Image()
    probe.src = src
    await probe.decode()
    state.image = src
    state.logo = 'upload'
    state.icon = true
    render()
  } catch (e) {
    toast(e.message || 'Не удалось прочитать PNG')
  }
}
$('compareNow').onclick = () => {
  state.view = state.view === 'compare' ? 'preview' : 'compare'
  render()
  scrollPreview()
}
$('jump').onclick = () => {
  state.view = 'preview'
  render()
  scrollPreview()
}
$('reset').onclick = () => {
  state = defaultState()
  if (customProject) {
    state.arch = [...new Set(files.map((f) => f.arch))]
    state.scope = files[0].scope
    state.prefer = state.sample = state.arch[0]
  }
  render()
  toast('Исходные настройки восстановлены')
}
$('expand').onclick = () => {
  let z = document.body.classList.toggle('zoom')
  $('expand').innerHTML = icon(z ? 'shrink' : 'expand')
  $('expand').title = z ? 'Свернуть (Esc)' : 'Раскрыть предпросмотр'
  $('expand').setAttribute('aria-label', $('expand').title)
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('dialog').open && document.body.classList.contains('zoom')) $('expand').click()
})
qa('.copy').forEach(
  (b) =>
    (b.onclick = async () => {
      try {
        await navigator.clipboard.writeText(markdown)
      } catch {
        let t = document.createElement('textarea')
        t.value = markdown
        document.body.append(t)
        t.select()
        const ok = document.execCommand('copy')
        t.remove()
        if (!ok) {
          state.view = 'code'
          render()
          return toast('Выдели и скопируй код вручную')
        }
      }
      toast('Markdown скопирован. SVG для него лежат в ZIP.')
    }),
)
// A Windows project may be described entirely by one or two GitHub release links.
// Manual mode never calls a network API or follows a download link to infer metadata.
let customProject = false,
  projectName = 'microsoft/PowerToys'
const example = { files, tag, rel, title: projectName, release: demo }
const originalPreview = {
  title: document.querySelector('.markup h3').textContent,
  desc: document.querySelector('.desc').textContent,
  home: $('repoHome').href,
}
const defaultURL = 'https://github.com/'
function switchProject(project) {
  customProject = project !== example
  isDemo = !customProject
  current = project.release || null
  historical = !!project.historical
  previous = project.previous || null
  state.mode = current && !historical ? 'commit' : 'static'
  state.confirmRule = false
  files = project.files
  rel = project.rel
  tag = project.tag
  projectName = project.title
  state.arch = [...new Set(files.map((f) => f.arch))]
  state.scope = customProject ? 'file' : 'user'
  state.prefer = state.sample = state.arch[0]
  state.view = 'preview'
  const home = defaultURL + projectName
  $('repoHome').href = home
  $('repoPath').textContent = projectName
  $('releaseTag').href = rel
  $('releaseName').textContent = tag || 'Latest'
  $('files').innerHTML =
    (customProject ? (files.length === 1 ? '1 файл' : '2 файла') : '4 установщика') + icon('right', 15)
  $('project').textContent = customProject ? 'Изменить' : 'Свой релиз'
  $('scope').hidden = customProject
  $('installLabel').hidden = customProject
  $('hero').hidden = customProject
  $('original').href = home + (customProject ? '' : '#readme')
  $('original').innerHTML = (customProject ? 'Репозиторий' : 'Оригинал') + icon('out', 14)
  document.querySelector('.ghmenu').hidden = customProject
  document.querySelector('.markup h3').textContent = customProject
    ? projectName.split('/')[1]
    : originalPreview.title
  document.querySelector('.desc').textContent = customProject
    ? project.description || projectName
    : originalPreview.desc
  $('canvas').classList.toggle('plain', customProject)
  $('releaseHint').hidden = !customProject
  $('demoStamp').hidden = customProject
  $('selectFiles').hidden = !current || isDemo
  render()
  $('dialog').close()
  scrollPreview()
}
function parseAsset(raw, weight, arch) {
  const title = arch === 'x64' ? 'x64' : 'ARM64'
  if (!raw.trim()) {
    if (weight.trim()) throw Error(title + ' — укажи ссылку или убери размер.')
    return null
  }
  let u
  try {
    u = new URL(raw.trim())
  } catch {
    throw Error(title + ' — проверь ссылку на файл.')
  }
  const m = u.pathname.match(
    /^\/([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)\/releases\/(download\/([^/]+)|latest\/download)\/([^/]+)$/,
  )
  if (
    u.origin !== 'https://github.com' ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    !m ||
    u.href.length > 2048
  ) {
    throw Error(
      title +
        ' — нужна прямая ссылка вида github.com/автор/проект/releases/download/версия/файл.exe без параметров.',
    )
  }
  let name, version
  try {
    name = decodeURIComponent(m[5])
    version = decodeURIComponent(m[4] || '')
  } catch {
    throw Error(title + ' — некорректная кодировка ссылки.')
  }
  if (
    /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069\\]/.test(name + version) ||
    name.includes('/') ||
    version.length > 128 ||
    name.length > 255
  )
    throw Error(title + ' — проверь название файла и версию.')
  if (!/\.(exe|msi|zip)$/i.test(name))
    throw Error(title + ' — выбери файл Windows с расширением EXE, MSI или ZIP.')
  const num = weight.trim().replace(',', '.')
  if (num && (!/^\d{1,5}(\.\d{1,3})?$/.test(num) || Number(num) <= 0 || Number(num) > 99999)) {
    throw Error(title + ' — введи размер файла в МБ, например 12,5.')
  }
  if (num && !version)
    throw Error('Для ссылки latest размер может измениться. Убери размер или вставь ссылку с версией.')
  const titlePath = m[1] + '/' + m[2]
  return {
    title: titlePath,
    rel: defaultURL + titlePath + '/releases/' + (version ? 'tag/' + m[4] : 'latest'),
    tag: version,
    asset: { name, url: u.href, arch, scope: 'file', size: num ? Math.round(Number(num) * 1e6) : 0 },
  }
}
function projectForm() {
  const fields = ['x64', 'arm64']
    .map((arch) => {
      const f = customProject && !current ? files.find((f) => f.arch === arch) : null
      const label = arch === 'x64' ? 'x64' : 'ARM64'
      return (
        '<div class="assetPair"><label>Windows ' +
        label +
        '<input autocomplete="off" type="text" inputmode="url" aria-label="Ссылка ' +
        label +
        '" id="url-' +
        arch +
        '" placeholder="https://github.com/…" value="' +
        (f ? xml(f.url) : '') +
        '"></label><label>Размер, МБ<input type="text" inputmode="decimal" aria-label="Размер ' +
        label +
        '" id="mb-' +
        arch +
        '" placeholder="—" value="' +
        (f && f.size ? f.size / 1e6 : '') +
        '"></label></div>'
      )
    })
    .join('')
  show(
    'Свой релиз для Windows',
    '<form id="fileForm"><p>Скопируй прямую ссылку на EXE, MSI или ZIP из GitHub Releases. Достаточно одного файла. Размер можно пропустить.</p>' +
      fields +
      '<div class="notice">Обе ссылки должны вести на файлы одного релиза. Укажи архитектуру сам. Конструктор не скачивает и не проверяет содержимое файлов.</div><div role="alert" id="issue"></div><div class="between">' +
      (customProject
        ? '<button type="button" class="subtle" id="demo">Вернуть PowerToys</button>'
        : '<button type="button" class="subtle" id="back">Отмена</button>') +
      '<button type="submit" class="solid">Применить</button></div></form>',
  )
  if (customProject) $('demo').onclick = () => loadDemo()
  else $('back').onclick = () => $('dialog').close()
  $('url-x64').focus()
  $('fileForm').onsubmit = (e) => {
    e.preventDefault()
    try {
      const items = ['x64', 'arm64']
        .map((a) => parseAsset($('url-' + a).value, $('mb-' + a).value, a))
        .filter(Boolean)
      if (!items.length) throw Error('Добавь хотя бы один файл.')
      if (items.length === 2) {
        if (items[0].rel !== items[1].rel) throw Error('Укажи файлы из одного репозитория и одного релиза.')
        if (items[0].asset.name === items[1].asset.name)
          throw Error('Для двух архитектур выбраны одинаковые файлы.')
      }
      cancelPending()
      status('')
      switchProject({ ...items[0], files: items.map((x) => x.asset) })
    } catch (error) {
      const m = error.message,
        tail = m.split(' — ').pop()
      $('issue').textContent = m.replace(tail, tr(tail))
    }
  }
}
$('project').onclick = projectForm
function openFiles(list, confirm = false) {
  const title = customProject ? projectName : 'Microsoft PowerToys'
  let body =
    '<p>' +
    xml(title) +
    ' · <a target="_blank" rel="noopener" href="' +
    xml(rel) +
    '">' +
    xml(tag || 'Latest') +
    '</a></p>'
  body += list
    .map((f) => {
      const meta = [
        archName(f),
        f.format?.toUpperCase() || f.name.split('.').pop().toUpperCase(),
        scope(f, locale),
        f.size ? size(f) : '',
      ]
        .filter(Boolean)
        .join(' · ')
      return (
        '<div class="fileRow">' +
        icon('win', 20) +
        '<div><code>' +
        xml(f.name) +
        '</code><small>' +
        meta +
        (selected().includes(f) ? ' · <span class="picked">' + t('Выбран', 'Selected') + '</span>' : '') +
        '</small></div><a class="icon" aria-label="' +
        t('Скачать ', 'Download ') +
        xml(f.name) +
        '" title="Скачать файл с GitHub" href="' +
        xml(f.url) +
        '">' +
        icon('dl') +
        '</a></div>'
      )
    })
    .join('')
  if (confirm)
    body +=
      '<p>В README кнопка ведёт прямо на файл. Чтобы скачать его с GitHub сейчас, нажми стрелку возле имени файла.</p>'
  else body += '<p>Стрелка скачивает настоящий файл с GitHub. Размеры указаны в десятичных мегабайтах.</p>'
  show(
    confirm ? 'Куда ведёт кнопка' : list.length === 4 ? 'Установщики релиза' : 'Ссылки выбранных кнопок',
    body,
  )
}
$('files').onclick = () => openFiles(files)
$('targets').onclick = () => openFiles(selected())

let locale = navigator.language.startsWith('ru') ? 'ru' : 'en'
let pending = null,
  conflict = '',
  invalid = '',
  remembered = new WeakMap()
const t = (ru, en) => (locale === 'ru' ? ru : en)
const tr = (s) => (locale === 'en' ? dictionary[s] || s : s)
function translate() {
  document.documentElement.lang = locale
  $('language').textContent = locale === 'en' ? 'RU' : 'EN'
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const n = walker.currentNode
    if (
      n.parentElement.closest(
        'script,pre,code,#repoPath,#releaseName,.markup,#status,#modeText,#releaseHint,.fileRow',
      )
    )
      continue
    const saved = remembered.get(n)
    const raw = saved && saved.rendered === n.nodeValue ? saved.source : n.nodeValue
    const val = raw.trim()
    if (!dictionary[val]) continue
    const next = raw.replace(val, tr(val))
    if (n.nodeValue !== next) n.nodeValue = next
    remembered.set(n, { source: raw, rendered: next })
  }
  for (const node of qa('[aria-label],[title]')) {
    for (const k of ['aria-label', 'title']) {
      const x = node.getAttribute(k)
      if (!x) continue
      const base = node.dataset[k === 'title' ? 'originalTitle' : 'originalAria'] || x
      if (dictionary[base]) {
        node.dataset[k === 'title' ? 'originalTitle' : 'originalAria'] = base
        node.setAttribute(k, tr(base))
      }
    }
  }
}
function settings(links) {
  const s = state
  const c = {
    schemaVersion: 1,
    repository: projectName,
    release: 'latest-stable',
    mode: s.mode,
    readme: 'README.md',
    language: s.lang,
    style: s.style,
    primary: s.prefer === 'none' ? 'none' : links.some((f) => f.arch === s.prefer) ? s.prefer : links[0].arch,
    showSize: s.size,
    showVersion: s.version,
    showIcon: s.icon,
    buttons: links.map(ruleFor),
  }
  if (s.style === 'custom') {
    c.custom = Object.fromEntries(
      ['shape', 'width', 'height', 'radius', 'color', 'logo'].map((k) => [k, s[k]]),
    )
    if (c.custom.logo === 'upload') c.custom.iconPath = PNG
  }
  return config(c, projectName)
}
function buildBlock(links) {
  const s = state,
    ready = !!current && !historical && !!ref
  for (const b of qa('#mode [data-v]')) {
    b.disabled = b.dataset.v !== 'static' && !ready
    if (!ready) s.mode = 'static'
    active(b, b.dataset.v === s.mode)
  }
  const blockData = block(s, links, tag, rel)
  $('links').replaceChildren()
  for (const { f, light, dark } of blockData.previews) {
    const item = s.theme === 'light' ? light : dark,
      anchor = document.createElement('a'),
      img = document.createElement('img')
    img.src = svgURI(item.svg)
    img.alt = item.alt
    anchor.href = f.url
    anchor.title = f.name
    anchor.append(img)
    anchor.onclick = (e) => {
      e.preventDefault()
      openFiles([f], true)
    }
    $('links').append(anchor)
  }
  $('notes').innerHTML = blockData.notes
  qa('.markup a:not(.btns a)').forEach((a) => {
    a.target = '_blank'
    a.rel = 'noopener'
  })
  markdown = blockData.markdown
  $('md').textContent = markdown
  bundle = {
    ...blockData.bundle,
    'buttons.md': markdown,
    'INSTALL.md': instructions(projectName, tag, s.mode, links, locale),
  }
  invalid = ''
  conflict = ''
  if (s.mode !== 'static') {
    try {
      const c = settings(links)
      const checked = resolve(projectName, c.buttons, current)
      if (checked.some((f, i) => f.url !== links[i].url)) throw Error('Different file selected')
      if (previous) {
        try {
          resolve(projectName, c.buttons, previous)
        } catch {
          conflict = t(
            'Шаблон не совпал с предыдущим релизом. Подтверди новое правило или выбери ручной режим.',
            'The pattern did not match the previous release. Confirm the new rule or choose static export.',
          )
        }
      }
      bundle[CFG] = JSON.stringify(c, null, 2) + '\n'
      bundle['.github/workflows/whereismyexe.yml'] = workflow(s.mode)
      if (c.custom?.iconPath)
        bundle[PNG] = Uint8Array.from(atob(state.image.split(',')[1]), (x) => x.charCodeAt(0))
    } catch (e) {
      invalid = t(
        'Нельзя однозначно повторить выбор. Проверь правила или используй ручной режим.',
        'Cannot repeat this selection reliably. Review the rules or switch to static mode.',
      )
    }
  }
  const info = {
    static: t(
      'Только Markdown и SVG. Новую версию добавляет автор.',
      'Markdown and SVG only. Updates are manual.',
    ),
    commit: t(
      'Action обновляет README в основной ветке после релиза. Нужна запись в ветку.',
      'Action updates README on release. Requires direct writes to the default branch.',
    ),
    pr: t(
      'Action готовит один pull request. Изменения появятся после слияния.',
      'Action prepares one pull request. Merge to publish changes.',
    ),
  }
  $('modeText').textContent = invalid || conflict || info[s.mode]
  $('modeText').classList.toggle('warn', !!(invalid || conflict))
  $('export').disabled = !!invalid
  $('releaseHint').textContent = t('Предпросмотр блока README', 'README block preview')
  $('demoStamp').textContent = t('ДЕМО · СОХРАНЁННЫЙ РЕЛИЗ', 'DEMO · SAVED RELEASE')
  if (!isDemo) $('files').innerHTML = links.length + ' ' + t('выбрано', 'selected') + icon('right', 15)
}
function install(download = false) {
  const auto = state.mode !== 'static'
  const list = Object.keys(bundle)
    .map((k) => '<div><code>' + xml(k) + '</code></div>')
    .join('')
  const rules = auto
    ? '<div class="ruleView">' +
      selected()
        .map((f) => '<div>' + archName(f) + ' · <code>' + xml(f.pattern) + '</code></div>')
        .join('') +
      '</div>'
    : ''
  const body =
    '<p>' +
    xml($('modeText').textContent) +
    '</p>' +
    rules +
    '<p>' +
    t('Перенеси в корень проекта папку whereismyexe/', 'Add whereismyexe/ to your project root') +
    (auto
      ? t(' и файлы из скрытой папки .github/.', ' and include the files from the hidden .github/ folder.')
      : '.') +
    ' ' +
    t(
      'Проверь конфликты имён. Вставь содержимое buttons.md в корневой README.md один раз. Подробности в INSTALL.md.',
      'Check for name conflicts. Paste buttons.md into the root README.md once. See INSTALL.md for details.',
    ) +
    '</p>' +
    (auto
      ? '<p>' +
        t(
          'Для публикации через GITHUB_TOKEN добавь шаг из инструкции после загрузки файлов.',
          'When publishing with GITHUB_TOKEN, add the step from INSTALL.md after uploading files.',
        ) +
        '</p>'
      : '') +
    '<div class="kit">' +
    list +
    '</div><button id="getKit" class="solid">' +
    icon('dl') +
    t(
      conflict ? 'Подтвердить и скачать' : 'Скачать ZIP',
      conflict ? 'Confirm and download' : 'Download ZIP',
    ) +
    '</button>'
  show(t('Как подключить', 'Installation'), body)
  $('getKit').disabled = !!invalid
  $('getKit').onclick = () => {
    $('dialog').close()
    saveZip()
  }
}
function saveZip() {
  const u = URL.createObjectURL(zip(bundle)),
    a = document.createElement('a')
  a.href = u
  a.download = 'WhereIsMyEXE-' + projectName.split('/')[1] + '-' + themes[state.style].name + '.zip'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(u), 12000)
  toast(t('Инструкция внутри ZIP · INSTALL.md', 'Instructions inside the ZIP · INSTALL.md'))
}
$('export').onclick = () => {
  if (conflict) install()
  else if (!invalid) saveZip()
}
$('install').onclick = () => install()
$('language').onclick = () => {
  locale = locale === 'ru' ? 'en' : 'ru'
  render()
}
function status(text = '', bad = false, latest = '') {
  $('status').hidden = !text
  $('status').classList.toggle('warn', bad)
  $('status').textContent = text
  if (latest) {
    const b = document.createElement('button')
    b.textContent = t('Перейти на Latest', 'Switch to Latest')
    b.onclick = () => {
      $('url').value = latest
      $('search').requestSubmit()
    }
    $('status').append(b)
  }
}
function cancelPending() {
  if (pending) pending.abort()
  pending = null
  $('submitRepo').textContent = t('Найти релиз', 'Find release')
  $('url').readOnly = false
}
function loadDemo() {
  cancelPending()
  $('url').value = ''
  status()
  switchProject(example)
}
$('example').onclick = loadDemo
const reasons = {
  upload: ['Загрузка не завершена', 'Upload incomplete'],
  url: ['Чужая ссылка', 'Unexpected URL'],
  format: ['Другой формат', 'Other format'],
  aux: ['Служебный файл', 'Auxiliary file'],
  os: ['Другая ОС', 'Other OS'],
  arch: ['Другая архитектура', 'Other architecture'],
  conflict: ['Противоречивое имя', 'Conflicting name'],
  unknown: ['Нужна архитектура', 'Confirm architecture'],
  zip: ['Проверь содержимое ZIP', 'Check ZIP contents'],
}
function askFiles(project, existing = false) {
  const rows = analyze(project.title, project.release)
  const possible = rows.filter((x) => x.file)
  if (!possible.length) throw new Failure('NO_SUPPORTED_ASSET', 'No candidates')
  const names = ['x64', 'arm64']
  let fields = ''
  for (const arch of names) {
    const candidates = possible.filter((x) => x.reason === 'unknown' || x.file.arch === arch)
    const confirmed = candidates.filter((x) => !x.manual)
    const before = existing ? files.find((f) => f.arch === arch) : null
    const best = existing ? before : confirmed.length === 1 ? confirmed[0].file : null
    if (!candidates.length) continue
    fields +=
      '<label class="picker">Windows ' +
      archName({ arch }) +
      '<select id="pick-' +
      arch +
      '"><option value="">' +
      t('Не добавлять', 'Skip') +
      '</option>' +
      candidates
        .map(
          ({ file: f, reason }) =>
            '<option value="' +
            f.id +
            '"' +
            (best?.id === f.id ? ' selected' : '') +
            '>' +
            xml(f.name) +
            (reason ? ' · ' + t(...reasons[reason]) : '') +
            '</option>',
        )
        .join('') +
      '</select></label>' +
      '<label class="picker">' +
      t('Правило следующего релиза', 'Next release rule') +
      '<input autocomplete="off" id="rule-' +
      arch +
      '" spellcheck="false"></label>'
  }
  const details = rows
    .map(
      ({ file: f, reason, name }) =>
        '<li><code>' +
        xml(name) +
        '</code> · ' +
        (reason
          ? t(...reasons[reason])
          : xml([archName(f), f.format, f.scope, f.kind, size(f)].join(' / '))) +
        '</li>',
    )
    .join('')
  const quick = possible.filter((x) => !x.reason)
  const groups = new Map()
  for (const { file: f } of quick) {
    const k = family(f)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(f)
  }
  const pairs = [...groups.values()].filter((g) => g.length === 2 && new Set(g.map((f) => f.arch)).size === 2)
  const presets = pairs
    .map(
      (g, i) =>
        '<button type="button" class="secondary" data-pair="' +
        i +
        '">' +
        xml(
          (g[0].scope === 'user'
            ? t('Для себя', 'Per user')
            : g[0].scope === 'machine'
              ? t('Для всех на ПК', 'All users')
              : g[0].name) +
            ' · ' +
            g[0].format.toUpperCase(),
        ) +
        '</button>',
    )
    .join('')
  show(
    t('Выбор файлов', 'Choose files'),
    '<form id="rules"><p>' +
      xml(project.title) +
      ' · ' +
      xml(project.tag) +
      '</p><div class="presets">' +
      presets +
      '</div>' +
      fields +
      '<p class="small">' +
      t(
        'Проверь продукт и тип установки. Для ZIP и неизвестной архитектуры подтверди соответствие сам. Токены правил',
        'Check product and scope. Confirm ZIP contents and unknown architectures yourself. Rule tokens',
      ) +
      ' <code>{version}</code>, <code>{tag}</code>, <code>{arch}</code>.</p><details><summary>' +
      t('Все файлы', 'All files') +
      ' (' +
      rows.length +
      ')</summary><ul>' +
      details +
      '</ul></details><div role="alert" id="issue"></div><button class="solid" type="submit">' +
      t('Применить', 'Apply') +
      '</button></form>',
  )
  function find(a) {
    return possible.find((x) => String(x.file.id) === $('pick-' + a)?.value)?.file
  }
  for (const a of names) {
    const pick = $('pick-' + a)
    if (!pick) continue
    pick.onchange = () => {
      const r = $('rule-' + a),
        f = find(a)
      r.disabled = !f
      r.value = f?.pattern || ''
    }
    pick.onchange()
    if (existing && find(a))
      $('rule-' + a).value = files.find((f) => f.arch === a)?.pattern || find(a).pattern
  }
  qa('[data-pair]').forEach(
    (b) =>
      (b.onclick = () => {
        for (const f of pairs[Number(b.dataset.pair)]) {
          const pick = $('pick-' + f.arch)
          pick.value = String(f.id)
          pick.onchange()
        }
      }),
  )
  $('rules').onsubmit = (e) => {
    e.preventDefault()
    const chosen = names
      .filter((a) => find(a))
      .map((a) => ({ ...find(a), arch: a, pattern: $('rule-' + a).value.trim() }))
    const issue = $('issue')
    if (!chosen.length || new Set(chosen.map((f) => f.id)).size !== chosen.length) {
      issue.textContent = t('Выбери разные файлы.', 'Choose distinct files.')
      return
    }
    if (new Set(chosen.map((f) => [f.kind, f.format, f.scope].join('/'))).size > 1) {
      issue.textContent = t(
        'Выбери один формат, тип и область установки.',
        'Select one format, type and scope.',
      )
      return
    }
    if (chosen.some((f) => !matches(f, project.tag, f.name))) {
      issue.textContent = t('Правило не совпало с файлом.', 'Rule does not match the file.')
      return
    }
    start({ ...project, files: chosen })
  }
}
function start(project) {
  switchProject(project)
  const { historical, title, tag, previous } = project
  const msg = historical
    ? t('Выбран тег для ручного экспорта.', 'Tag selected for static export.')
    : t('Релиз загружен', 'Release loaded')
  status(
    title +
      ' · ' +
      tag +
      ' · ' +
      msg +
      (previous ? ' · ' + t('Сравнение с ', 'Compared to ') + previous.tag_name : ''),
    false,
    historical ? title : '',
  )
}
$('selectFiles').onclick = () =>
  askFiles(
    {
      title: projectName,
      files,
      tag,
      rel,
      release: current,
      previous,
      historical,
      description: document.querySelector('.desc').textContent,
    },
    true,
  )
function errorText(e) {
  const messages = {
    BAD_URL: ['Вставь ссылку GitHub или owner/repo.', 'Enter a GitHub URL or owner/repo.'],
    REPO_UNAVAILABLE: [
      'Публичный проект недоступен. Проверь адрес и доступ.',
      'Public repository unavailable. Verify the URL and visibility.',
    ],
    NO_RELEASE: [
      'Нет доступного релиза. Тег без публикации не подходит.',
      'No published release found. A tag alone is not a release.',
    ],
    NO_SUPPORTED_ASSET: [
      'Подходящих файлов Windows нет. Используй ручные ссылки.',
      'No supported Windows assets. Try manual links.',
    ],
    RATE_LIMIT: ['Лимит GitHub API. Повтори позже. ', 'GitHub API limit. Try again later. '],
    NETWORK: [
      'Нет полного ответа GitHub. Проверь сеть и повтори.',
      'Incomplete GitHub response. Check your connection and retry.',
    ],
  }
  return (
    (messages[e.code] ? t(...messages[e.code]) : t('Не удалось импортировать. ', 'Import failed. ')) +
    (e.code === 'RATE_LIMIT' ? e.message : '')
  )
}
$('search').onsubmit = async (e) => {
  e.preventDefault()
  const input = $('url').value
  if (pending && pending.input === input) {
    cancelPending()
    status(t('Импорт отменён.', 'Import cancelled.'))
    return
  }
  cancelPending()
  const task = new AbortController()
  pending = task
  task.input = input
  const api = new Github({ signal: task.signal })
  $('submitRepo').textContent = t('Отмена', 'Cancel')
  try {
    status(t('Ищу проект…', 'Looking up repository…'))
    const ask = repository(input),
      info = await api.info(ask.repo)
    task.signal.throwIfAborted()
    status(t('Получаю релиз и вложения…', 'Loading release assets…'))
    const title = info.full_name,
      release = await api.release(title, ask.tag)
    const rows = analyze(title, release)
    if (!rows.some((row) => row.file)) throw new Failure('NO_SUPPORTED_ASSET', '')
    const history = ask.tag ? null : await api.previous(title, release)
    task.signal.throwIfAborted()
    const project = {
      title,
      release,
      description: info.description,
      tag: release.tag_name,
      rel: release.html_url,
      historical: !!ask.tag,
      previous: history,
    }
    const picked = rows
      .filter((x) => x.file && !x.reason)
      .map((x) => x.file)
      .sort((a, b) => b.arch.localeCompare(a.arch))
    if (
      ask.repo.toLowerCase() !== title.toLowerCase() ||
      !picked.length ||
      new Set(picked.map((f) => f.arch)).size !== picked.length ||
      new Set(picked.map((f) => family(f))).size !== 1
    ) {
      status(
        title +
          ' · ' +
          t(
            'Требуется выбор файлов. До подтверждения открыт прежний проект.',
            'Confirm files to switch from the current project.',
          ),
      )
      askFiles(project)
    } else start({ ...project, files: picked })
  } catch (err) {
    if (!task.signal.aborted)
      status(errorText(err) + ' ' + t('Внизу остался ', 'Still showing ') + projectName + '.', true)
  } finally {
    if (pending === task) cancelPending()
  }
}
$('url').oninput = () => {
  if (pending) {
    cancelPending()
    status()
  }
}
$('help').onclick = () =>
  show(
    t('Как это работает', 'How it works'),
    t(
      '<p>1. Вставь ссылку на публичный проект GitHub. Конструктор читает только метаданные релизов. Если подходят несколько файлов, выбери нужные и проверь шаблон.</p><p>2. Выбери стиль. Для Custom поддерживается свой PNG до 256 КиБ и 1024 × 1024.</p><p>3. Скачай архив и следуй INSTALL.md. Кнопки ведут прямо на GitHub. Отметка о размере не гарантирует безопасность файла.</p>',
      '<p>1. Enter a public GitHub repository. Only release metadata is read. Review ambiguous files and patterns before use.</p><p>2. Choose a style. Custom accepts a PNG up to 256 KiB and 1024 × 1024.</p><p>3. Download the kit and follow INSTALL.md. Buttons point directly to GitHub. File size does not establish safety.</p>',
    ) +
      '<p><a href="https://github.com/cuk3/WhereIsMyEXE#installation" target="_blank" rel="noopener">GitHub · WhereIsMyEXE ↗</a></p>' +
      '<p>© 2026 <a href="https://github.com/cuk3" target="_blank" rel="noopener">cuk3</a> · ' +
      '<a href="https://github.com/cuk3/WhereIsMyEXE/blob/main/LICENSE" target="_blank" rel="noopener">MIT</a></p>',
  )
render()
