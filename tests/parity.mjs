import fs from 'node:fs'
import assert from 'node:assert/strict'
import lib from '../.build/library.cjs'
const read = (n) => fs.readFileSync(process.argv[2] + '/' + n)
const raw = JSON.parse(read(lib.CFG))
const r = JSON.parse(
  fs.readFileSync('src/web/' + (raw.repository === 'localsend/localsend' ? 'localsend' : 'demo') + '.json'),
)
const c = lib.config(raw, lib.repository(r.html_url).repo)
const icon = c.custom?.iconPath ? 'data:image/png;base64,' + read(lib.PNG).toString('base64') : ''
const result = lib.block(lib.view(c, icon), lib.resolve(c.repository, c.buttons, r), r.tag_name, r.html_url)
for (const [path, value] of Object.entries({ ...result.bundle, 'buttons.md': result.markdown }))
  assert.equal(read(path).toString(), value)
