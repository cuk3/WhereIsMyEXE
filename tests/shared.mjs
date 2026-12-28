import fs from 'node:fs'
import lib from '../.build/library.cjs'
export const demo = JSON.parse(fs.readFileSync('src/web/demo.json'))
export const repo = 'microsoft/PowerToys'
export const setup = lib
  .analyze(repo, demo)
  .filter((r) => r.file?.scope === 'user')
  .map(({ file: { platform, ...legacy } }) => legacy)
  .sort((a, b) => (a.arch === 'x64' ? -1 : 1))
export function settings(mode = 'commit') {
  return {
    schemaVersion: 1,
    repository: repo,
    release: 'latest-stable',
    mode,
    readme: 'README.md',
    style: 'native',
    language: 'en',
    primary: 'x64',
    showSize: true,
    showIcon: true,
    showVersion: true,
    buttons: setup.map(lib.ruleFor),
  }
}
export function release(v = '0.104.1', names) {
  const prefix = 'https://github.com/' + repo + '/releases/'
  const tag = 'v' + v
  const files = names || setup.map((a) => a.name.replace('0.103.3551', v))
  const id = 20000000 + Number(v.split('.').at(-1))
  const assets = files.map((name, i) => ({
    name,
    id: id + i,
    state: 'uploaded',
    size: (200 + i + (id % 10)) * 1e6,
    browser_download_url: prefix + 'download/' + tag + '/' + encodeURIComponent(name),
  }))
  return { id, draft: false, prerelease: false, tag_name: tag, html_url: prefix + 'tag/' + tag, assets }
}
export const marker = lib.START + '\nold\n' + lib.END
export const original = '\uFEFF# My project\r\n\r\n' + marker.replaceAll('\n', '\r\n') + '\r\n\r\nbottom  '
