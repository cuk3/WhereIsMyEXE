# Development and troubleshooting

**English** · [Русский](development.ru.md)

Use Node.js 24 and the committed npm lockfile. The browser tests need Python 3.11, Playwright and Edge or Chromium. Run these commands from the repository root.

```sh
npm ci
python -m pip install playwright==1.66.1
python -m playwright install chromium
npm test
npm run e2e
node scripts/samples.mjs
git diff -- dist/index.cjs examples/
```

On Linux, use `python -m playwright install --with-deps chromium` to install system libraries too. `npm test` builds the self-contained HTML in `.build/index.html` and the Action in `dist/index.cjs` before running the Node.js tests. After the browser tests, `node scripts/samples.mjs` generates the English and Russian README examples. Run `npm run dev` and open [localhost](http://127.0.0.1:4173/) to try the builder.

Set `ACTION_SHA` to the full commit SHA before building the HTML to test automatic kit export. Production builds use the full SHA of the Action commit published in the public repository. Without this variable the build reads `action.lock`, then falls back to the latest commit touching `dist/index.cjs` in a Git checkout. With no pin, the site offers static exports only.

[Repository CI](../.github/workflows/ci.yml) uses Node.js 24 and Chromium. It passes `github.sha` as the test pin for the revision being built, which is the pushed revision on `push` and GitHub's simulated merge on `pull_request`. This workflow has read-only repository access. The tests use saved release metadata and check the simulated Git Data API, permissions and byte parity between browser and Node exports. [GitHub event and SHA reference](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request)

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
