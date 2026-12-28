// Local maintainer tool. Preview by default, never writes to GitHub.
import { readFileSync, writeFileSync, realpathSync, lstatSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import lib from '../.build/library.cjs'
const {
  values: { root, apply, fixture },
} = parseArgs({
  options: {
    root: { type: 'string' },
    apply: { type: 'boolean' },
    fixture: { type: 'string' },
  },
})
if (!root) throw Error('Use --root <project> [--fixture release.json] [--apply]')
const dir = realpathSync(root)
function read(path, optional = false) {
  const absolute = join(dir, path)
  let stat
  try {
    stat = lstatSync(absolute)
  } catch (e) {
    if (e.code === 'ENOENT' && optional) return null
    throw e
  }
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > 2097152 || realpathSync(absolute) !== absolute)
    throw Error('Unsafe path ' + path)
  return readFileSync(absolute)
}
const c = JSON.parse(read(lib.CFG))
lib.config(c, c.repository)
const svgDir = join(dir, 'whereismyexe')
if (existsSync(svgDir) && (!lstatSync(svgDir).isDirectory() || realpathSync(svgDir) !== svgDir))
  throw Error('Expected regular whereismyexe directory')
let logo = ''
if (c.custom?.logo === 'upload') {
  const bytes = read(lib.PNG)
  lib.checkPNG(bytes)
  logo = 'data:image/png;base64,' + bytes.toString('base64')
}
const before = read(lib.README)
if (!Buffer.from(before.toString()).equals(before)) throw Error('README must be UTF-8')
const r = fixture ? JSON.parse(readFileSync(fixture)) : await new lib.Github().release(c.repository)
if (lib.repository(r.html_url).repo !== c.repository || lib.repository(r.html_url).tag !== r.tag_name)
  throw Error('Wrong release')
const picked = lib.resolve(c.repository, c.buttons, r)
const { bundle, markdown } = lib.block(lib.view(c, logo), picked, r.tag_name, r.html_url)
const next = { ...bundle, [lib.README]: lib.replaceBlock(before.toString(), markdown) }
const changed = Object.keys(next).filter((p) => read(p, true)?.toString() !== next[p])
if (apply && changed.length) {
  if (!read(lib.README).equals(before)) throw Error('README changed')
  mkdirSync(svgDir, { recursive: true })
  for (const path of changed) writeFileSync(join(dir, path), next[path])
}
console.log(
  JSON.stringify(
    {
      status: changed.length ? (apply ? 'applied' : 'check') : 'unchanged',
      tag: r.tag_name,
      files: picked.map((f) => f.name),
      changed,
    },
    null,
    2,
  ),
)
