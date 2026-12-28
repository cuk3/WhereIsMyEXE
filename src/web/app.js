import { icon } from '../core/icons.js'
import { make, themes, scope, archName, size, xml, svgURI } from '../core/themes.js'
import { block } from '../core/render.ts'
import { analyze, repository, resolve, ruleFor, family, matches, Failure } from '../core/release.ts'
import { checkPNG, config, CFG, PNG } from '../core/config.ts'
import { Github } from '../core/api.ts'
import { zip } from './zip.js'
import demo from './demo.json'
import multi from './localsend.json'
import {
  slot,
  isCLI,
  targetName,
  formatName,
  platforms,
  architectures,
  systems,
  supports,
  iconName,
  order,
  inspectName,
} from '../core/targets.ts'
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
    enabled: [],
    scope: 'user',
    prefer: 'none',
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
    sample: '',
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
const available = () => files.filter((f) => !isDemo || f.scope === state.scope)
const selected = () => available().filter((f) => state.enabled.includes(slot(f)))
const label = (f) => targetName(f) + ' · ' + formatName(f)
const option = (v, caption) => '<option value="' + xml(v) + '">' + xml(caption) + '</option>'
function updateTargets() {
  const all = available()
  const focus = document.activeElement?.id
  const root = $('arch')
  root.replaceChildren()
  function change(ids, enable) {
    const keep = state.enabled.filter((k) => !ids.includes(k))
    const next = enable ? [...keep, ...ids] : keep
    if (!next.length) return toast(t('Оставь хотя бы одну кнопку', 'Keep at least one button'))
    if (next.length > 32) return toast(t('Можно выбрать до 32 кнопок', 'Choose up to 32 buttons'))
    state.enabled = next
    render()
  }
  for (const p of systems) {
    const list = all.filter((f) => f.platform === p)
    if (!list.length) continue
    const group = document.createElement('div')
    group.className = 'platform'
    const ids = list.map(slot),
      count = ids.filter((k) => state.enabled.includes(k)).length
    const header = document.createElement('button')
    header.id = 'group-' + p
    header.className = 'platformHead'
    header.title = t('Выбрать или убрать все кнопки · ', 'Toggle all buttons · ') + platforms[p]
    header.innerHTML =
      icon(iconName(p), 17) + platforms[p] + '<small>' + count + ' / ' + list.length + '</small>'
    header.setAttribute('aria-pressed', count === 0 ? 'false' : count === list.length ? 'true' : 'mixed')
    header.onclick = () => change(ids, count !== ids.length)
    group.append(header)
    const buttons = document.createElement('div')
    buttons.className = 'variants'
    for (const f of list) {
      const b = document.createElement('button'),
        k = slot(f)
      b.id = 'toggle-' + k
      b.dataset.target = k
      b.title = f.name
      b.setAttribute('aria-label', label(f))
      const enabled = state.enabled.includes(k)
      active(b, enabled)
      b.innerHTML =
        '<span>' +
        icon('check', 11) +
        '</span>' +
        (archName(f) || t('CPU не указан', 'CPU unknown')) +
        ' <b>' +
        formatName(f) +
        (isCLI(f) ? ' · CLI' : '') +
        '</b>'
      b.onclick = () => change([k], !enabled)
      buttons.append(b)
    }
    group.append(buttons)
    root.append(group)
  }
  if (focus && root.contains($(focus))) $(focus).focus({ preventScroll: true })
  const links = selected()
  if (state.prefer !== 'none' && !state.enabled.includes(state.prefer)) state.prefer = slot(links[0])
  $('prefer').innerHTML =
    links.map((f) => option(slot(f), label(f))).join('') + option('none', t('Не выделять', 'No emphasis'))
  $('prefer').value = state.prefer
  document.querySelector('#logo [data-v="win"]').innerHTML = icon(iconName(links[0].platform), 18)
}
$('prefer').onchange = (e) => {
  state.prefer = e.target.value
  render()
}
function active(b, val) {
  b.classList.toggle('active', val)
  b.setAttribute('aria-pressed', String(val))
}
function updateControls() {
  updateTargets()
  const s = state
  qa('[data-v]').forEach((b) => {
    const k = b.parentNode.id
    active(b, s[k] === b.dataset.v && (k !== 'logo' || s.icon))
  })
  document.querySelector('[data-toggle="size"]').hidden = !selected().some((f) => f.size)
  document.querySelector('[data-toggle="version"]').hidden = !tag
  qa('[data-toggle]').forEach((b) => active(b, s[b.dataset.toggle]))
  qa('[data-color]').forEach((b) => active(b, s.color === b.dataset.color))
  $('custom').parentElement.classList.toggle('own', !colors.includes(s.color))
  if (document.activeElement !== $('hex')) $('hex').value = s.color
  $('custom').value = s.color
  $('customPanel').hidden = s.style !== 'custom'
  $('primary').hidden = s.style !== 'native'
  $('height').min = s.shape === 'badge' ? 30 : 48
  $('radius').max = Math.floor(s.height / 2)
  for (const field of ['width', 'height', 'radius']) {
    $(field).value = s[field]
    $(field).nextElementSibling.textContent = s[field] + ' px'
  }
  $('iconCaption').textContent = s.style === 'custom' ? 'Показать значок' : 'Значок платформы'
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
  if (!links.some((f) => slot(f) === state.sample)) state.sample = slot(links[0])
  const file = links.find((f) => slot(f) === state.sample)
  $('sample').innerHTML = links.map((f) => option(slot(f), label(f))).join('')
  $('sample').value = state.sample
  $('sample').onchange = (e) => {
    state.sample = e.target.value
    compare(links)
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
  if (suspended) return translate()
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
      if (k === 'shape') {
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
  state.enabled = [...initialSelection]
  state.prefer = state.sample = state.enabled[0]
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
      if (suspended) return
      const text = markdown
      try {
        await navigator.clipboard.writeText(text)
      } catch {
        if (suspended || text !== markdown) return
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
// A pasted link can also be used for a static export.
// Manual mode never calls a network API or follows a download link to infer metadata.
let initialSelection = [],
  customProject = false,
  projectName = 'microsoft/PowerToys'
const example = { files, tag, rel, title: projectName, release: demo }
const originalPreview = {
  title: document.querySelector('.markup h3').textContent,
  desc: document.querySelector('.desc').textContent,
  home: $('repoHome').href,
}
const defaultURL = 'https://github.com/'
let suspended = false,
  loadedURL = ''
function suspendProject() {
  // Retain the last selection for explicit restoration, but discard all export surfaces.
  suspended = true
  markdown = ''
  bundle = {}
  $('md').textContent = ''
  $('dialog').close()
  $('contents').replaceChildren()
  $('toast').hidden = true
  document.querySelector('main').hidden = true
  $('resume').hidden = false
  for (const b of qa('.copy, #export, #install')) b.disabled = true
  translate()
}
function resumeProject() {
  suspended = false
  document.querySelector('main').hidden = false
  $('resume').hidden = true
  for (const b of qa('.copy, #install')) b.disabled = false
  render()
}
$('restore').onclick = () => {
  cancelPending()
  $('url').value = loadedURL
  if (loadedURL) releaseStatus()
  else status()
  resumeProject()
}
function switchProject(project, scroll = true, preserve = false) {
  loadedURL = $('url').value
  customProject = project !== example
  isDemo = !customProject
  current = project.release || null
  historical = !!project.historical
  previous = project.previous || null
  if (!preserve) state.mode = current && !historical ? 'commit' : 'static'
  files = [...project.files].sort(order)
  rel = project.rel
  tag = project.tag
  projectName = project.title
  initialSelection = project.enabled || [...new Set(files.map(slot))]
  state.enabled = [...initialSelection]
  state.scope = customProject ? 'file' : 'user'
  if (!preserve) state.prefer = state.sample = state.enabled[0]
  state.view = 'preview'
  const home = defaultURL + projectName
  $('repoHome').href = home
  $('repoPath').textContent = projectName
  $('releaseTag').href = rel
  $('releaseName').textContent = tag || 'Latest'
  if (isDemo) $('files').innerHTML = '4 установщика' + icon('right', 15)
  $('project').textContent = current ? 'Ссылки вручную' : 'Изменить'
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
  $('demoStamp').hidden = current !== demo && current !== multi
  $('selectFiles').hidden = !current || isDemo
  resumeProject()
  $('dialog').close()
  if (scroll) scrollPreview()
}
function parseAsset(raw, weight, index) {
  const title = '#' + (index + 1)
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
  const detected = inspectName(name.toLowerCase())
  if (!detected.format) throw Error(title + ' — ' + t('Неподдерживаемый файл', 'Unsupported file'))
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
    asset: { ...detected, name, url: u.href, scope: 'file', size: num ? Math.round(Number(num) * 1e6) : 0 },
  }
}
// An explicit choice can fill a gap in a name, but cannot contradict a known OS or CPU.
function targetFields(host, detected, chosen = detected) {
  const os = document.createElement('select'),
    cpu = document.createElement('select')
  host.replaceChildren(os, cpu)
  os.setAttribute('aria-label', t('Платформа', 'Platform'))
  cpu.setAttribute('aria-label', t('Архитектура', 'Architecture'))
  const allowed = systems.filter(
    (p) => (!detected.platform || detected.platform === p) && supports(p, detected.arch, detected.format),
  )
  os.innerHTML =
    (detected.platform ? '' : option('', t('Выбери ОС', 'Choose OS'))) +
    allowed.map((p) => option(p, platforms[p])).join('')
  os.value = chosen.platform || ''
  os.disabled = !!detected.platform
  function update() {
    const a = detected.arch === 'generic' && os.value ? architectures[os.value] : [detected.arch]
    cpu.innerHTML = a
      .map((arch) =>
        option(arch, archName({ arch, platform: os.value }) || t('CPU не указан', 'CPU unknown')),
      )
      .join('')
    cpu.value = a.includes(chosen.arch) ? chosen.arch : detected.arch
    cpu.disabled = detected.arch !== 'generic' || !os.value
  }
  os.onchange = update
  update()
  return () => ({ platform: os.value, arch: cpu.value })
}
function checkSelection(chosen) {
  if (!chosen.length || chosen.length > 32)
    throw Error(t('Выбери от 1 до 32 кнопок.', 'Choose 1 to 32 buttons.'))
  const ids = new Set()
  for (const f of chosen) {
    if (!f.platform || !supports(f.platform, f.arch, f.format))
      throw Error(t('Укажи платформу для ', 'Choose the platform for ') + f.name)
    if (ids.has(slot(f))) throw Error(t('Оставь один файл для ', 'Select just one file for ') + label(f))
    ids.add(slot(f))
  }
}
function projectForm() {
  const prior = !suspended && !current ? files : []
  show(
    t('Ссылки на файлы', 'Direct links'),
    '<form id="fileForm"><p>' +
      t(
        'Вставь прямые ссылки из одного релиза GitHub. Размер можно пропустить.',
        'Paste direct download links from the same GitHub release. Size is optional.',
      ) +
      '</p><div id="manualList"></div><button id="addLink" class="subtle" type="button">' +
      t('+ Добавить ссылку', '+ Add link') +
      '</button><div class="notice">' +
      t(
        'Платформу и архитектуру определяем по имени файла. Проверь их перед экспортом. В этом режиме кнопки обновляются вручную.',
        'Platform and CPU come from the filename. Check them before export. This mode creates static buttons.',
      ) +
      '</div><div role="alert" id="issue"></div><div class="between"><button type="button" class="subtle" id="back">Отмена</button><button type="submit" class="solid">Применить</button></div></form>',
  )
  const rows = []
  function append(f) {
    const i = rows.length
    const wrap = document.createElement('div')
    wrap.innerHTML =
      '<div class="assetPair"><label>' +
      t('Ссылка', 'URL') +
      ' ' +
      (i + 1) +
      '<input autocomplete="off" type="text" inputmode="url" id="url-' +
      i +
      '" placeholder="https://github.com/…" value="' +
      xml(f?.url || '') +
      '"></label><label>Размер, МБ<input type="text" inputmode="decimal" id="mb-' +
      i +
      '" placeholder="—" value="' +
      (f?.size ? f.size / 1e6 : '') +
      '"></label></div><div class="targetFields"></div>'
    $('manualList').append(wrap)
    const input = $('url-' + i),
      mb = $('mb-' + i),
      host = wrap.lastChild
    let read = () => ({})
    input.oninput = () => {
      host.replaceChildren()
      try {
        const item = parseAsset(input.value, '', i)
        if (item) {
          read = targetFields(host, item.asset, f?.url === input.value ? f : item.asset)
          if (isCLI(item.asset)) host.append(t('CLI · Командная строка', 'CLI · Command line'))
        }
      } catch {
        /* Validate the complete URL on submit. */
      }
    }
    input.oninput()
    rows.push(() => {
      const item = parseAsset(input.value, mb.value, i)
      if (item) Object.assign(item.asset, read())
      return item
    })
    $('addLink').hidden = rows.length >= 32
    return input
  }
  if (prior.length) prior.forEach(append)
  else append()
  $('addLink').onclick = () => {
    append().focus()
    translate()
  }
  $('back').onclick = () => $('dialog').close()
  translate()
  $('url-0').focus()
  $('fileForm').onsubmit = (e) => {
    e.preventDefault()
    try {
      const items = rows.map((read) => read()).filter(Boolean)
      if (!items.length) throw Error('Добавь хотя бы один файл.')
      if (items.some((item) => item.rel !== items[0].rel))
        throw Error('Укажи файлы из одного репозитория и одного релиза.')
      if (new Set(items.map((item) => item.asset.name)).size !== items.length)
        throw Error('Для двух архитектур выбраны одинаковые файлы.')
      const picked = items.map((x) => x.asset)
      checkSelection(picked)
      cancelPending()
      $('url').value = ''
      status('')
      switchProject({ ...items[0], files: picked })
    } catch (error) {
      const m = error.message,
        tail = m.split(' — ').pop()
      $('issue').textContent = m.replace(tail, tr(tail))
    }
  }
}

$('project').onclick = projectForm
$('manual').onclick = () => {
  cancelPending()
  status()
  projectForm()
}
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
        targetName(f),
        f.format?.toUpperCase() || f.name.split('.').pop().toUpperCase(),
        scope(f, locale),
        f.size ? size(f) : '',
      ]
        .filter(Boolean)
        .join(' · ')
      return (
        '<div class="fileRow">' +
        icon(iconName(f.platform), 20) +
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
    confirm
      ? 'Куда ведёт кнопка'
      : isDemo && list.length === 4
        ? 'Установщики релиза'
        : 'Ссылки выбранных кнопок',
    body,
  )
}
$('files').onclick = () => openFiles(isDemo ? files : selected())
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
  $('copyHint').textContent = t(
    'Для Markdown нужны SVG из ZIP. Перенеси папку whereismyexe/ в корень репозитория.',
    'Markdown needs the SVGs from the ZIP. Copy whereismyexe/ to the repository root.',
  )
  if (suspended) {
    $('resume').querySelector('span').textContent = t(
      'Экспорт приостановлен. Загрузи релиз или вернись к проекту.',
      'Export paused. Load a release or return to the previous project.',
    )
    $('restore').textContent = t('Вернуться к ', 'Return to ') + projectName
    $('manual').textContent = t('Ссылки вручную', 'Direct links')
  }
  $('submitRepo').textContent = pending ? t('Отмена', 'Cancel') : t('Найти релиз', 'Find release')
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
    schemaVersion: 2,
    repository: projectName,
    release: 'latest-stable',
    mode: s.mode,
    readme: 'README.md',
    language: s.lang,
    style: s.style,
    primary: s.prefer,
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
function install() {
  if (suspended) return
  const auto = state.mode !== 'static'
  const list = Object.keys(bundle)
    .map((k) => '<div><code>' + xml(k) + '</code></div>')
    .join('')
  const rules = auto
    ? '<div class="ruleView">' +
      selected()
        .map((f) => '<div>' + label(f) + ' · <code>' + xml(f.pattern) + '</code></div>')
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
  if (suspended || invalid) return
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
  if (showingRelease) releaseStatus()
  render()
}
let showingRelease = false
function status(text = '', bad = false, latest = '') {
  showingRelease = false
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
function loadMulti(scroll = true) {
  cancelPending()
  $('url').value = ''
  status()
  const title = 'localsend/localsend'
  const sampleFiles = analyze(title, multi)
    .filter((r) => r.file && r.file.platform && !isCLI(r.file))
    .map((r) => r.file)
  switchProject(
    {
      title,
      files: sampleFiles,
      release: multi,
      rel: multi.html_url,
      tag: multi.tag_name,
      description: 'Share files with nearby devices over your local network.',
      enabled: [
        'windows-x64-exe',
        'windows-arm64-zip',
        'macos-generic-dmg',
        'linux-x64-appimage',
        'linux-arm64-deb',
        'android-arm64-apk',
      ],
    },
    scroll,
  )
}
$('multi').onclick = () => loadMulti()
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
  unknown: ['Архитектура не указана', 'Unspecified architecture'],
  zip: ['Укажи платформу', 'Choose platform'],
}
function askFiles(project, existing = false) {
  const rows = analyze(project.title, project.release)
  const possible = rows
    .filter((r) => r.file)
    .map((r) => r.file)
    .sort(
      (a, b) => Number(isCLI(a)) - Number(isCLI(b)) || Number(!a.platform) - Number(!b.platform) || order(a, b),
    )
  const duplicates = new Set(),
    unique = new Map()
  for (const f of possible) {
    if (!f.platform || isCLI(f)) continue
    const key = slot(f)
    if (unique.has(key)) duplicates.add(key)
    unique.set(key, f)
  }
  for (const key of duplicates) unique.delete(key)
  const excluded = rows.filter((r) => !r.file)
  const initial = existing ? selected() : [...unique.values()].slice(0, 32)
  const groups = new Map()
  for (const f of possible.filter((f) => !isCLI(f) && f.platform === 'windows' && f.scope !== 'file')) {
    const key = family(f)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(f)
  }
  const pairs = [...groups.values()].filter((g) => g.length >= 2 && new Set(g.map(slot)).size === g.length)
  const presets = pairs
    .map(
      (g, i) =>
        '<button type="button" class="secondary" data-pair="' +
        i +
        '">' +
        (g[0].scope === 'user' ? t('Для себя', 'Per user') : t('Для всех на ПК', 'All users')) +
        ' · ' +
        formatName(g[0]) +
        '</button>',
    )
    .join('')
  show(
    t('Файлы и правила', 'Files and rules'),
    '<form id="rules"><p>' +
      xml(project.title) +
      ' · ' +
      xml(project.tag) +
      '</p><p class="small">' +
      t(
        'Выбери один файл на каждое сочетание ОС, архитектуры и формата. Если архитектура неизвестна, её можно не выводить.',
        'Pick one file per platform, architecture and format. Leave an unknown architecture unspecified to hide it on the button.',
      ) +
      (possible.some(isCLI)
        ? t(
            ' Внизу отдельно перечислены версии для командной строки (CLI). Отметь их вручную, если они нужны.',
            ' Command-line builds (CLI) are listed separately below. Select them explicitly if needed.',
          )
        : '') +
      '</p><div class="presets">' +
      presets +
      '<button type="button" class="subtle" id="clearPicks">' +
      t('Снять все', 'Clear all') +
      '</button></div>' +
      '<div id="candidates"></div><p class="small">' +
      t('В шаблонах имён можно использовать', 'Filename patterns support') +
      ' <code>{version}</code>, <code>{tag}</code>, <code>{arch}</code>.</p>' +
      (excluded.length
        ? '<details><summary>' +
          t('Пропущенные файлы', 'Skipped files') +
          ' (' +
          excluded.length +
          ')</summary><ul>' +
          excluded
            .map((r) => '<li><code>' + xml(r.name) + '</code> · ' + t(...reasons[r.reason]) + '</li>')
            .join('') +
          '</ul></details>'
        : '') +
      '<div class="ruleActions"><div role="alert" id="issue"></div><button class="solid" type="submit">' +
      t('Применить', 'Apply') +
      '</button></div></form>',
  )
  let group
  const fields = possible.map((f) => {
    const section = (isCLI(f) ? 'CLI · ' : '') +
      (platforms[f.platform] || t('Платформа не указана', 'Unspecified platform'))
    if (group !== section) {
      group = section
      const heading = document.createElement('h4')
      heading.textContent = section
      $('candidates').append(heading)
    }
    const before = existing && files.find((a) => a.id === f.id)
    const row = document.createElement('div')
    row.className = 'candidate'
    const hint = duplicates.has(slot(f))
      ? t('Выбери вариант', 'Choose a variant')
      : !f.platform
        ? t('Укажи ОС', 'Choose OS')
        : ''
    row.innerHTML =
      '<label class="candidateName"><input type="checkbox" value="' +
      f.id +
      '"><span><code>' +
      xml(f.name) +
      '</code><small>' +
      [
        isCLI(f) ? t('CLI · Командная строка', 'CLI · Command line') : '',
        archName(f) || t('Архитектура не указана', 'Unspecified CPU'),
        formatName(f),
        scope(f, locale),
        size(f),
        hint,
      ]
        .filter(Boolean)
        .join(' · ') +
      '</small></span></label>' +
      '<div class="targetFields"></div><details><summary>' +
      t('Шаблон имени', 'Filename pattern') +
      '</summary><label class="picker">' +
      t('Правило следующего релиза', 'Next release rule') +
      '<input autocomplete="off" type="text" spellcheck="false" value="' +
      xml(before?.pattern || f.pattern) +
      '"></label></details>'
    $('candidates').append(row)
    const check = row.querySelector('input'),
      input = row.querySelector('.picker input')
    check.checked = initial.some((a) => a.id === f.id)
    const read =
      !f.platform || f.arch === 'generic'
        ? targetFields(row.querySelector('.targetFields'), f, before || f)
        : () => ({})
    return { f, check, value: () => ({ ...f, ...read(), pattern: input.value.trim() }) }
  })
  $('clearPicks').onclick = () => fields.forEach((a) => (a.check.checked = false))
  for (const b of qa('[data-pair]'))
    b.onclick = () => {
      const chosen = pairs[Number(b.dataset.pair)]
      for (const a of fields)
        if (chosen.some((f) => slot(f) === slot(a.f))) a.check.checked = chosen.includes(a.f)
    }
  $('rules').onsubmit = (e) => {
    e.preventDefault()
    try {
      const chosen = fields.filter((a) => a.check.checked).map((a) => a.value())
      checkSelection(chosen)
      for (const f of chosen) {
        if (!matches(f, project.tag, f.name))
          throw Error(t('Шаблон не совпал с файлом ', 'Rule did not match ') + f.name)
      }
      // Retain unchecked variants in the sidebar for quick changes.
      const catalog = new Map(unique)
      // Only a manually approved alternative can replace a duplicate target.
      if (existing) for (const f of files) catalog.set(slot(f), f)
      const activeIds = new Set(chosen.map((f) => f.id))
      for (const [k, f] of catalog) if (activeIds.has(f.id)) catalog.delete(k)
      for (const f of chosen) catalog.set(slot(f), f)
      start({ ...project, files: [...catalog.values()], enabled: chosen.map(slot) }, existing)
    } catch (error) {
      $('issue').textContent = error.message
    }
  }
}

function start(project, existing = false) {
  switchProject(project, true, existing)
  if (project.release === multi) status()
  else releaseStatus()
}
function releaseStatus() {
  const title = projectName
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
  showingRelease = true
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
    NO_SUPPORTED_ASSET: ['Не нашёл поддерживаемых файлов в релизе.', 'No supported files in this release.'],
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
  suspendProject()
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
    task.signal.throwIfAborted()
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
      .filter((r) => r.file?.platform)
      .map((r) => r.file)
      .sort(order)
    if (
      ask.repo.toLowerCase() !== title.toLowerCase() ||
      !picked.length ||
      picked.length > 32 ||
      rows.some((r) => r.file && (!r.file.platform || isCLI(r.file))) ||
      new Set(picked.map(slot)).size !== picked.length
    ) {
      status(title + ' · ' + t('Подтверди выбор файлов.', 'Review the release files.'))
      askFiles(project)
    } else start({ ...project, files: picked })
  } catch (err) {
    if (!task.signal.aborted) status(errorText(err), true)
  } finally {
    if (pending === task) cancelPending()
  }
}
$('url').oninput = () => {
  cancelPending()
  status()
  suspendProject()
}
$('help').onclick = () =>
  show(
    t('Как это работает', 'How it works'),
    t(
      '<p>1. Вставь ссылку на публичный проект GitHub. Конструктор читает только метаданные релизов. Выбери платформы и форматы. Если архитектура не указана, уточни её в разделе «Файлы и правила» или оставь только название платформы.</p><p>2. Выбери стиль. Для Custom поддерживается свой PNG до 256 КиБ и 1024 × 1024.</p><p>3. Скачай архив и следуй INSTALL.md. Кнопки ведут прямо на GitHub. Отметка о размере не гарантирует безопасность файла.</p>',
      '<p>1. Enter a public GitHub repository. Only release metadata is read. Choose platforms and formats. For unspecified architectures, use Files and rules to set one or keep just the platform name.</p><p>2. Choose a style. Custom accepts a PNG up to 256 KiB and 1024 × 1024.</p><p>3. Download the kit and follow INSTALL.md. Buttons point directly to GitHub. File size does not establish safety.</p>',
    ) +
      '<p><a href="https://github.com/cuk3/WhereIsMyEXE#installation" target="_blank" rel="noopener">GitHub · WhereIsMyEXE ↗</a></p>' +
      '<p>© 2026 <a href="https://github.com/cuk3" target="_blank" rel="noopener">cuk3</a> · ' +
      '<a href="https://github.com/cuk3/WhereIsMyEXE/blob/main/LICENSE" target="_blank" rel="noopener">MIT</a></p>',
  )
loadMulti(false)
