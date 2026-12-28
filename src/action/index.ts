import { appendFileSync, readFileSync } from 'node:fs'
import { sync } from './sync.ts'
import { Github } from '../core/api.ts'
import { Failure } from '../core/release.ts'
const env = process.env
function summary(text: string) {
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, text + '\n')
}
function safe(s: string) {
  return s.replace(/[^a-zA-Z0-9 ._:\/-]/gu, (c) => '&#' + c.codePointAt(0) + ';')
}
const guidance: Record<string, string> = {
  AMBIGUOUS: 'Choose a unique pattern. Review any open update PR before merging.',
  MISSING_ASSET: 'Finish uploading all files or revise the rule. An open update PR may be outdated.',
  BAD_CONFIG: 'Re-export the kit and check configuration, repo name and paths.',
  BAD_MARKERS: 'Restore the original comment pair around the README block.',
  PR_DISABLED:
    'Review the pending branch and Actions permissions. https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository',
  WRITE_DENIED: 'Check workflow permissions or switch to PR mode.',
  STALE_INPUT: 'Check concurrent updates and branch rules before retrying.',
  BRANCH_DIVERGED: 'Inspect the update branch. Do not overwrite human edits.',
  VERIFY_FAILED: 'Check the commit and revert only the generated changes if needed.',
}
async function run() {
  const repo = env.GITHUB_REPOSITORY,
    token = env.INPUT_TOKEN,
    mode = env.INPUT_MODE
  if (
    !repo ||
    !token ||
    !mode ||
    !env.GITHUB_EVENT_PATH ||
    !['true', 'false'].includes(env.INPUT_CHECK || '')
  )
    throw new Failure('BAD_CONFIG', 'Missing inputs')
  const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'))
  if (env.GITHUB_EVENT_NAME === 'release' && (event.release.draft || event.release.prerelease)) {
    summary('Skipped non-stable release.')
    return
  }
  if (
    !['schedule', 'workflow_dispatch', 'release', 'push', 'workflow_call', 'repository_dispatch'].includes(
      env.GITHUB_EVENT_NAME || '',
    )
  )
    throw new Failure('BAD_CONFIG', 'Unsupported event')
  if (
    env.GITHUB_EVENT_NAME === 'workflow_dispatch' &&
    env.GITHUB_REF !== 'refs/heads/' + event.repository.default_branch
  )
    throw new Failure('BAD_CONFIG', 'Dispatch on the default branch')
  const result = await sync(new Github({ token }), {
    repo,
    mode,
    check: env.INPUT_CHECK === 'true',
    eventId: event.release?.id,
  })
  console.log('WhereIsMyEXE: ' + result.status)
  summary(
    '## WhereIsMyEXE · ' +
      result.status +
      '\n\n' +
      safe(result.tag) +
      ' · [Result](' +
      result.url.replace(/[<>\s()\\\[\]]/g, (c: string) => '%' + c.charCodeAt(0).toString(16)) +
      ')\n\n' +
      result.files.map((f) => '- ' + safe(f)).join('\n') +
      '\n\n' +
      result.paths.join(', ') +
      '\n\n' +
      result.note,
  )
}
run().catch((e) => {
  const code = e instanceof Failure ? e.code : 'ERROR'
  const detail = e instanceof Failure ? safe(e.message) : 'Unexpected error'
  const note = guidance[code] || 'Inspect the release and the branch before retrying.'
  summary('## WhereIsMyEXE · ' + code + '\n\n' + detail + '\n\n' + note)
  console.error(code + ': ' + detail + ' / ' + note)
  process.exitCode = 1
})
