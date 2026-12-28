# Development and troubleshooting

**English** · [Русский](development.ru.md)

Use Node.js 24 (tested with 24.13.0) and the committed npm lockfile. There are no runtime npm dependencies.

```sh
npm ci
npm test
npm run build
npm run e2e
node scripts/samples.mjs
npm run dev
```

The browser tests use Python 3, Playwright and Edge or Chromium. Install with `python -m pip install playwright` and, if needed, `python -m playwright install chromium`. After the browser tests, `node scripts/samples.mjs` generates the English and Russian README examples. Open [localhost](http://127.0.0.1:4173/) for development. The self-contained HTML is in `.build/index.html`. The checked-in Action runs `dist/index.cjs`. Review any diff in that bundle after rebuilding.

Production builds set `ACTION_SHA` to the full tested Git commit. Without this variable the build reads `action.lock` or the latest commit touching the Action bundle in a Git checkout. Without any pin the site allows static exports only. The local tests cover saved GitHub metadata, permissions, a simulated Git Data API backed by real Git objects, browser export and byte parity. They do not publish anything.

## Local review of an installed kit

```sh
npm run preview -- --root ../my-project
npm run preview -- --root ../my-project --apply
```

The first command lists changed paths without writing. The second writes local files only. Review the diff before committing. For the LocalSend configuration under `examples/` add `--fixture src/web/localsend.json`. The PowerToys fixture is in `src/web/demo.json`. Use an isolated copy for experiments. Local writes are individual file operations. The hosted Action instead constructs a Git tree and advances one ref without force.

## Failure codes

| Code | Recovery |
| --- | --- |
| BAD_URL, REPO_UNAVAILABLE | Check the public GitHub URL and visibility. |
| NO_RELEASE, NO_SUPPORTED_ASSET | Publish a stable release and upload supported release files. |
| NETWORK, RATE_LIMIT | Retry after connectivity returns or the API limit resets. |
| BAD_CONFIG, BAD_MARKERS | Check the schema, mode, owner, UTF-8 files, paths and single marker pair. |
| MISSING_ASSET, AMBIGUOUS | Verify the exact filenames and scope. Inspect pending PRs before merging. |
| WRITE_DENIED, PR_DISABLED | Review permissions with a maintainer. Inspect the bot branch after a failed PR creation. |
| BRANCH_DIVERGED, STALE_INPUT | Inspect concurrent edits or branch rules. Avoid force-pushing over other work. |
| VERIFY_FAILED | Inspect the referenced commit before attempting a retry or reverting it. |

The JSON schema documents file structure. The runtime also checks the active repository, unique slot assignments, primary button, shape constraints, pattern tokens and file paths. PNGs are limited to 256 KiB and 1024 × 1024. The builder decodes the uploaded image, and the Action checks PNG structure, dimensions and chunk checksums.
