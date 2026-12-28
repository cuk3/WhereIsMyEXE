# Contributing

## Report a problem

Search [open and closed issues](https://github.com/cuk3/WhereIsMyEXE/issues?q=is%3Aissue) for the same behavior. When reporting a bug, include the version or pinned SHA, a public repository and release tag if relevant, steps to reproduce, and the expected and actual results. For an Action failure, include the update mode and a public run link or the relevant error. Remove tokens, private URLs and personal data from all attachments.

For a feature request, describe the result you want and the workflow it would help. Both forms are available under [New issue](https://github.com/cuk3/WhereIsMyEXE/issues/new/choose).

## Check changes locally

Work from the repository root with Node.js 24, Python 3.11 and Git on `PATH`. The `npm test` command builds the Action and standalone HTML before running the Node.js tests. For browser tests, use Edge or install Playwright Chromium.

```sh
npm ci
python -m pip install playwright==1.66.1
python -m playwright install chromium
npm test
npm run e2e
node scripts/samples.mjs
git diff -- dist/index.cjs examples/
```

On Linux, use `python -m playwright install --with-deps chromium` to include system dependencies. Set `ACTION_SHA` to a full commit SHA before `npm test` to exercise automatic kit export. A local Git checkout can instead use the build's fallback pin. See the [development guide](docs/development.md) for the pin order and local preview commands.

## Submit a pull request

Fork the repository and work on a branch. Include a focused change and any affected regenerated files under `dist/` or `examples/`. Open a pull request describing the behavior, how you verified it and any linked issue. For visible changes, attach a screenshot or give the reviewer steps to see the result. Include the output or relevant failure from the local checks. The [CI workflow](.github/workflows/ci.yml) checks Node and Chromium tests and compares regenerated files on GitHub.
