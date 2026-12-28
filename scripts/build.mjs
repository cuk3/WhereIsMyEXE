import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { execSync } from 'node:child_process'
const read = (p) => readFileSync(p, 'utf8').replaceAll('\r\n', '\n')
// Both the Action and the standalone page can be distributed as a single file.
const banner = { js: '/*!\n' + read('LICENSE').trimEnd() + '\n*/' }
mkdirSync('.build', { recursive: true })
mkdirSync('dist', { recursive: true })
const shared = { bundle: true, target: 'node24', platform: 'node', format: 'cjs', charset: 'utf8' }
await build({ ...shared, banner, entryPoints: ['src/action/index.ts'], outfile: 'dist/index.cjs' })
let sha = process.env.ACTION_SHA
if (!sha && existsSync('action.lock')) sha = read('action.lock').trim()
if (!sha)
  try {
    sha = execSync('git log -1 --format=%H -- dist/index.cjs', { encoding: 'utf8' }).trim()
  } catch {}
if (sha && !/^[a-f0-9]{40}$/.test(sha)) throw Error('Invalid ACTION_SHA')
if (!sha) console.log('Development site: automatic exports disabled without a published SHA.')
const webopts = {
  bundle: true,
  banner,
  target: 'es2022',
  charset: 'utf8',
  define: { __ACTION_REF__: JSON.stringify(sha || '') },
  loader: { '.yml': 'text' },
}
const js = await build({ ...webopts, entryPoints: ['src/web/app.js'], minify: true, write: false })
const html = read('src/web/index.html')
  .replace('__CSS__', () => read('src/web/style.css') + read('src/web/import.css'))
  .replace('__JS__', () => js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
writeFileSync('.build/index.html', html)
await build({
  ...shared,
  entryPoints: ['tests/exports.ts'],
  outfile: '.build/library.cjs',
  loader: { '.yml': 'text' },
  define: { __ACTION_REF__: JSON.stringify(sha || '0'.repeat(40)) },
})
